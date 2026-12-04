import type { components } from "@puzivo/api-client";
import {
  type Env,
  jwtClaims,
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
const pageSize = 50;
const cursorPrefix = "v1.";

function result(
  body: Catalog | Profile | ErrorBody,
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

function readProfile(
  data: unknown,
  actor: string,
  guest: boolean,
): Profile | null {
  if (!Array.isArray(data) || data.length !== 1) return null;
  const row: unknown = data[0];
  const accountType = guest ? "guest" : "registered";
  if (
    !record(row) ||
    row.id !== actor ||
    typeof row.playerNumber !== "string" ||
    !/^[1-9][0-9]{0,18}$/.test(row.playerNumber) ||
    !(
      row.nickname === null ||
      (typeof row.nickname === "string" &&
        [...row.nickname].length >= 1 &&
        [...row.nickname].length <= 40)
    ) ||
    typeof row.locale !== "string" ||
    [...row.locale].length < 1 ||
    [...row.locale].length > 35 ||
    !(
      row.rankingCountry === null ||
      (typeof row.rankingCountry === "string" &&
        /^[A-Z]{2}$/.test(row.rankingCountry))
    ) ||
    row.accountType !== accountType
  )
    return null;
  return {
    id: actor,
    playerNumber: row.playerNumber,
    nickname: row.nickname,
    locale: row.locale,
    rankingCountry: row.rankingCountry,
    accountType,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const requestId = crypto.randomUUID();
    const headers = new Headers({
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-request-id": requestId,
      vary: "Origin",
    });
    const allowedOrigin = origin(env.WEB_ORIGIN);
    const callerOrigin = request.headers.get("origin");
    if (allowedOrigin && allowedOrigin === callerOrigin) {
      headers.set("access-control-allow-origin", allowedOrigin);
      headers.set("access-control-expose-headers", "X-Request-Id");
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

    if (url.pathname !== "/v1/catalog" && url.pathname !== "/v1/profile") {
      return error(404, "not_found", "Route not found.");
    }
    if (request.method === "OPTIONS") {
      if (
        !allowedOrigin ||
        allowedOrigin !== callerOrigin ||
        request.headers.get("access-control-request-method") !== "GET"
      ) {
        return error(403, "forbidden", "Origin or method is unavailable.");
      }
      headers.set("access-control-allow-methods", "GET");
      headers.set("access-control-allow-headers", "Authorization");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "GET") {
      headers.set("allow", "GET, OPTIONS");
      return error(405, "method_not_allowed", "This route accepts GET.");
    }

    try {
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
        const { data, status } = await requestJson(upstream, config.key);
        if (status !== 200) return unavailable();
        const catalog = readCatalogPage(data, cdn, after);
        return catalog ? result(catalog, 200, headers) : unavailable();
      }

      if (url.searchParams.size)
        return error(
          400,
          "invalid_query",
          "Profile requires no query parameters.",
        );
      const token = request.headers
        .get("authorization")
        ?.match(/^Bearer ([\w.-]+)$/i)?.[1];
      if (!token) return unauthorized();
      const claims = jwtClaims(token);
      if (
        !claims ||
        typeof claims.sub !== "string" ||
        !uuid.test(claims.sub) ||
        claims.role !== "authenticated" ||
        claims.aud !== "authenticated" ||
        typeof claims.exp !== "number" ||
        !Number.isSafeInteger(claims.exp) ||
        claims.exp <= Date.now() / 1000 ||
        typeof claims.is_anonymous !== "boolean"
      )
        return unauthorized();
      const config = supabaseConfig(env);
      if (!config) return unavailable();
      if (claims.iss !== `${config.base}/auth/v1`) return unauthorized();

      // Supabase Auth verifies the signature. PostgREST receives the same token
      // for its own validation and the security-invoker policy.
      const identity = await requestJson(
        new URL("/auth/v1/user", config.base),
        config.key,
        token,
      );
      if ([400, 401, 403, 404].includes(identity.status)) return unauthorized();
      if (identity.status !== 200) return unavailable();
      if (!record(identity.data) || identity.data.id !== claims.sub)
        return unauthorized();

      const upstream = new URL("/rest/v1/puzivo_profile_self", config.base);
      upstream.searchParams.set(
        "select",
        "id,playerNumber,nickname,locale,rankingCountry,accountType",
      );
      upstream.searchParams.set("limit", "2");
      const { data, status } = await requestJson(upstream, config.key, token);
      if (status === 401 || status === 403) return unauthorized();
      if (status !== 200) return unavailable();
      if (Array.isArray(data) && data.length === 0)
        return error(404, "not_found", "Profile unavailable.");
      const profile = readProfile(data, claims.sub, claims.is_anonymous);
      return profile ? result(profile, 200, headers) : unavailable();
    } catch {
      return unavailable();
    }
  },
};
