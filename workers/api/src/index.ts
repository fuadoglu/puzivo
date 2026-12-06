import type { components } from "@puzivo/api-client";
import { advertisingRoute, runAdvertising } from "./advertising.js";
import {
  changePublication,
  edgeCountry,
  publicationRoute,
  readCatalogObject,
} from "./catalog-publication.js";
import { controlCenterRoute, readControlCenter } from "./control-center.js";
import {
  challengeCursor,
  pageSize,
  readBootstrap,
  readChallenges,
  readCountries,
  readOfficialResult,
} from "./discovery.js";
import { readProfile, runIdentity } from "./identity.js";
import { leagueRoute, runLeague } from "./leagues.js";
import { moderationRoute, runModeration } from "./moderation.js";
import { privateSharingRoute, runPrivateSharing } from "./private-sharing.js";
import { rankedRoute, runRanked } from "./ranked.js";
import {
  authenticatePlayer,
  type Env,
  origin,
  record,
  requestJson,
  sha256,
  supabaseConfig,
  uuid,
} from "./supabase.js";

type Catalog = components["schemas"]["Catalog"];
type CatalogItem = components["schemas"]["CatalogItem"];
type Profile = components["schemas"]["Profile"];
type ErrorBody = components["schemas"]["Error"];
const cursorPrefix = "v1.";

function result(
  body:
    | Catalog
    | Profile
    | ErrorBody
    | components["schemas"][
        | "Bootstrap"
        | "CountryPage"
        | "ChallengePage"
        | "Result"],
  status: number,
  headers: Headers,
) {
  return Response.json(body, { status, headers });
}

function readCatalogPage(
  data: unknown,
  cdn: string,
  after: string | null,
): Catalog | null {
  if (!Array.isArray(data) || data.length > pageSize + 1) return null;
  const items: CatalogItem[] = [];
  let previous = after;
  for (const row of data) {
    if (
      !record(row) ||
      typeof row.id !== "string" ||
      !uuid.test(row.id) ||
      (previous !== null && row.id <= previous) ||
      typeof row.version !== "number" ||
      !Number.isInteger(row.version) ||
      row.version < 1 ||
      row.version > 2147483647 ||
      typeof row.sha256 !== "string" ||
      !sha256.test(row.sha256) ||
      typeof row.width !== "number" ||
      !Number.isInteger(row.width) ||
      row.width < 2 ||
      row.width > 8192 ||
      typeof row.height !== "number" ||
      !Number.isInteger(row.height) ||
      row.height < 3 ||
      row.height > 12288 ||
      row.width * 3 !== row.height * 2
    )
      return null;
    const { id, version, sha256: hash, width, height } = row;
    if (items.length < pageSize) {
      items.push({
        id,
        version,
        sha256: hash,
        width,
        height,
        imageUrl: `${cdn}/catalog/${id}/${version}/${hash}.webp`,
      });
    }
    previous = row.id;
  }
  const last = items.at(-1);
  return {
    items,
    cursor: data.length > pageSize && last ? cursorPrefix + last.id : null,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const advertising = advertisingRoute(url.pathname);
    const publication = publicationRoute(url.pathname);
    const catalogObject = url.pathname.startsWith("/catalog/");
    const controlCenter = controlCenterRoute(url.pathname);
    const requestId = crypto.randomUUID();
    const headers = new Headers({
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-request-id": requestId,
      vary: "Origin",
    });
    const allowedOrigin = origin(
      publication || controlCenter || advertising?.scope === "management"
        ? env.ADMIN_WEB_ORIGIN
        : env.WEB_ORIGIN,
    );
    const callerOrigin = request.headers.get("origin");
    if (allowedOrigin && allowedOrigin === callerOrigin) {
      headers.set("access-control-allow-origin", allowedOrigin);
      headers.set("access-control-expose-headers", "X-Request-Id, Retry-After");
    }
    const error = (status: number, code: string, message: string) =>
      result({ code, message, requestId }, status, headers);
    const unavailable = () =>
      error(
        503,
        "unavailable",
        "The requested data is temporarily unavailable.",
      );
    const unauthorized = () => {
      headers.set("www-authenticate", "Bearer");
      return error(401, "unauthorized", "A valid player session is required.");
    };

    const sessionId = url.pathname.match(
      /^\/v1\/sessions\/([^/]+)\/result$/,
    )?.[1];
    const sharing = privateSharingRoute(url.pathname);
    const league = leagueRoute(url.pathname);
    const profileRoute = url.pathname === "/v1/profile";
    const bootstrapIdentity = url.pathname === "/v1/identity/bootstrap";
    const identity =
      bootstrapIdentity || (profileRoute && request.method === "PATCH");
    const moderation = moderationRoute(url.pathname);
    const ranked = rankedRoute(url.pathname);
    const commands = advertising ?? sharing ?? league;
    const methods = profileRoute
      ? ["GET", "PATCH"]
      : publication || bootstrapIdentity || moderation || ranked
        ? ["POST"]
        : commands
          ? Object.keys(commands.actions)
          : catalogObject
            ? ["GET", "HEAD"]
            : ["GET"];
    if (
      !sessionId &&
      !publication &&
      !catalogObject &&
      !commands &&
      !identity &&
      !moderation &&
      !ranked &&
      !controlCenter &&
      ![
        "/v1/catalog",
        "/v1/profile",
        "/v1/bootstrap",
        "/v1/countries",
        "/v1/challenges",
      ].includes(url.pathname)
    ) {
      return error(404, "not_found", "Route not found.");
    }
    if (request.method === "OPTIONS") {
      const requestedMethod = request.headers.get(
        "access-control-request-method",
      );
      if (
        !allowedOrigin ||
        allowedOrigin !== callerOrigin ||
        !requestedMethod ||
        !methods.includes(requestedMethod)
      ) {
        return error(403, "forbidden", "Origin or method is unavailable.");
      }
      headers.set("access-control-allow-methods", methods.join(", "));
      headers.set(
        "access-control-allow-headers",
        (commands ||
          profileRoute ||
          identity ||
          moderation ||
          ranked ||
          publication) &&
          requestedMethod !== "GET"
          ? "Authorization, Content-Type, Idempotency-Key"
          : "Authorization",
      );
      return new Response(null, { status: 204, headers });
    }
    if (!methods.includes(request.method)) {
      headers.set("allow", [...methods, "OPTIONS"].join(", "));
      return error(
        405,
        "method_not_allowed",
        "This route does not accept that method.",
      );
    }

    try {
      if (catalogObject) {
        const response = await readCatalogObject(request, url, env);
        if (response.status === 404)
          return error(404, "not_found", "Catalog image unavailable.");
        if (response.status !== 200) return unavailable();
        headers.set("content-type", "image/webp");
        headers.set("content-length", String(response.object.size));
        if (request.method === "HEAD") await response.object.body.cancel();
        return new Response(
          request.method === "HEAD" ? null : response.object.body,
          { headers },
        );
      }
      if (publication) {
        const status = await changePublication(request, url, publication, env);
        if (status === 200) {
          const body: components["schemas"]["Ack"] = {
            id: publication.id,
            status:
              publication.operation === "publish" ? "accepted" : "completed",
          };
          return Response.json(body, { headers });
        }
        if (status === 401) return unauthorized();
        if (status === 403)
          return error(
            403,
            "forbidden",
            "Catalog publication requires an authorized staff session.",
          );
        if (status === 400)
          return error(
            400,
            "invalid_request",
            "Check the publication request.",
          );
        if (status === 404)
          return error(404, "not_found", "Catalog revision unavailable.");
        if (status === 409)
          return error(
            409,
            "conflict",
            "Catalog publication conflicts with existing state.",
          );
        return unavailable();
      }
      if (controlCenter) {
        const response = await readControlCenter(
          request,
          url,
          controlCenter,
          env,
        );
        if (response.status === 200) {
          return Response.json(response.body, { status: 200, headers });
        }
        if (response.status === 401) return unauthorized();
        if (response.status === 400) {
          return error(
            400,
            "invalid_request",
            "Check the Control Center query.",
          );
        }
        if (response.status === 403) {
          return error(
            403,
            "forbidden",
            "This staff session cannot access the requested view.",
          );
        }
        return unavailable();
      }
      const command = ranked
        ? await runRanked(request, url, ranked, env)
        : identity
          ? await runIdentity(request, url, env)
          : moderation
            ? await runModeration(request, url, moderation, env)
            : advertising
              ? await runAdvertising(request, url, advertising, env)
              : league
                ? await runLeague(request, url, league, env)
                : sharing
                  ? await runPrivateSharing(request, url, sharing, env)
                  : null;
      if (command) {
        const { status, body } = command;
        const resource = ranked
          ? "ranked play"
          : identity
            ? bootstrapIdentity
              ? "identity bootstrap"
              : "profile update"
            : moderation
              ? "moderation"
              : advertising
                ? "advertising"
                : league
                  ? "league"
                  : "private puzzle";
        if (body) return Response.json(body, { status, headers });
        switch (status) {
          case 204:
            return new Response(null, { status, headers });
          case 400:
            return error(
              400,
              "invalid_request",
              `Check the ${resource} request.`,
            );
          case 401:
            return unauthorized();
          case 403:
            return error(
              403,
              "forbidden",
              ranked
                ? "Ranked play is unavailable for this account."
                : advertising
                  ? "An authorized advertising account is required."
                  : league
                    ? "Your league role does not permit this action."
                    : identity
                      ? "This account cannot change its online profile."
                      : moderation
                        ? "This account cannot submit a moderation request."
                        : "This account is not eligible for private sharing.",
            );
          case 404:
            return error(
              404,
              "not_found",
              ranked
                ? "The ranked challenge or session is unavailable."
                : advertising
                  ? "Advertising resource unavailable."
                  : league
                    ? "League resource unavailable."
                    : identity
                      ? "Online profile unavailable."
                      : moderation
                        ? "Moderation target unavailable."
                        : "Private puzzle resource unavailable.",
            );
          case 409:
            return error(
              409,
              "conflict",
              `This ${resource} request conflicts with existing state.`,
            );
          case 429:
            headers.set(
              "retry-after",
              moderation?.action === "report"
                ? "3600"
                : league ||
                    identity ||
                    moderation ||
                    ranked ||
                    advertising?.actions.POST === "creative"
                  ? "60"
                  : "5",
            );
            return error(
              429,
              "rate_limited",
              `Retry this ${resource} request later.`,
            );
          default:
            return unavailable();
        }
      }
      if (url.pathname === "/v1/catalog") {
        const cursor = url.searchParams.get("cursor");
        const after = cursor?.slice(cursorPrefix.length) ?? null;
        if (
          [...url.searchParams.keys()].some((key) => key !== "cursor") ||
          url.searchParams.getAll("cursor").length > 1 ||
          (cursor !== null &&
            (!cursor.startsWith(cursorPrefix) || !after || !uuid.test(after)))
        ) {
          return error(
            400,
            "invalid_cursor",
            "Use the cursor returned by the previous catalog page.",
          );
        }
        const config = supabaseConfig(env);
        const cdn = origin(env.CATALOG_CDN_URL);
        if (!config || !cdn) return unavailable();
        const upstream = new URL("/rest/v1/puzivo_catalog_public", config.base);
        upstream.searchParams.set("select", "id,version,sha256,width,height");
        upstream.searchParams.set("order", "id.asc");
        upstream.searchParams.set("limit", String(pageSize + 1));
        if (after) upstream.searchParams.set("id", `gt.${after}`);
        const country = env.CATALOG_ORIGIN ? edgeCountry(request) : null;
        const { data, status } = country
          ? await requestJson(
              new URL("/rest/v1/rpc/puzivo_catalog_manifest", config.base),
              config.key,
              undefined,
              { country, after_id: after },
            )
          : await requestJson(upstream, config.key);
        if (status !== 200) return unavailable();
        const catalog = readCatalogPage(data, cdn, after);
        return catalog ? result(catalog, 200, headers) : unavailable();
      }

      const publicRead =
        url.pathname === "/v1/bootstrap" || url.pathname === "/v1/countries";
      const discovery = url.pathname === "/v1/challenges";
      if (!discovery && url.searchParams.size) {
        return error(
          400,
          "invalid_query",
          "This route accepts no query parameters.",
        );
      }
      if (sessionId && !uuid.test(sessionId)) {
        return error(400, "invalid_session", "Use a valid session ID.");
      }
      const rawCursor = discovery ? url.searchParams.get("cursor") : null;
      const after = rawCursor === null ? null : challengeCursor(rawCursor);
      if (
        discovery &&
        ([...url.searchParams.keys()].some((key) => key !== "cursor") ||
          url.searchParams.getAll("cursor").length > 1 ||
          (rawCursor !== null && !after))
      ) {
        return error(
          400,
          "invalid_cursor",
          "Use the cursor returned by the previous challenge page.",
        );
      }

      if (publicRead) {
        const config = supabaseConfig(env);
        if (!config) return unavailable();
        const bootstrap = url.pathname === "/v1/bootstrap";
        const upstream = new URL(
          bootstrap
            ? "/rest/v1/puzivo_bootstrap_public"
            : "/rest/v1/puzivo_countries_public",
          config.base,
        );
        if (!bootstrap) {
          upstream.searchParams.set("order", "code.asc");
          upstream.searchParams.set("limit", "250");
        }
        const { data, status } = await requestJson(upstream, config.key);
        if (status !== 200) return unavailable();
        const body = bootstrap ? readBootstrap(data) : readCountries(data);
        return body ? result(body, 200, headers) : unavailable();
      }

      const player = await authenticatePlayer(request, env);
      if (player.kind === "unauthorized") return unauthorized();
      if (player.kind === "unavailable") return unavailable();
      const { config, token } = player;

      const upstream = new URL(
        discovery
          ? "/rest/v1/puzivo_challenges_self"
          : sessionId
            ? "/rest/v1/puzivo_session_results_self"
            : "/rest/v1/puzivo_profile_self",
        config.base,
      );
      if (discovery) {
        upstream.searchParams.set("select", "id,startsAt,endsAt,grid,status");
        upstream.searchParams.set("order", "startsAt.desc,id.desc");
        upstream.searchParams.set("limit", String(pageSize + 1));
        if (after) {
          upstream.searchParams.set(
            "or",
            `(startsAt.lt.${after.startsAt},and(startsAt.eq.${after.startsAt},id.lt.${after.id}))`,
          );
        }
      } else {
        upstream.searchParams.set("limit", "2");
        if (sessionId) {
          upstream.searchParams.set(
            "select",
            "sessionId,id,status,elapsedMs,points",
          );
          upstream.searchParams.set("sessionId", `eq.${sessionId}`);
        } else {
          upstream.searchParams.set(
            "select",
            "id,playerNumber,nickname,locale,rankingCountry,accountType",
          );
        }
      }

      const { data, status } = await requestJson(upstream, config.key, token);
      if (status === 401 || status === 403) return unauthorized();
      if (status !== 200) return unavailable();
      if (!discovery && Array.isArray(data) && data.length === 0) {
        return error(
          404,
          "not_found",
          sessionId ? "Result unavailable." : "Profile unavailable.",
        );
      }
      const body = discovery
        ? readChallenges(data, after)
        : sessionId
          ? readOfficialResult(data, sessionId)
          : readProfile(data, player.actor, player.guest);
      return body ? result(body, 200, headers) : unavailable();
    } catch {
      return unavailable();
    }
  },
};
