import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { createPuzivoClient } from "@puzivo/api-client";
import worker from "../dist/index.js";

const actor = "aaaaaaaa-0000-4000-8000-000000000001";
const other = "aaaaaaaa-0000-4000-8000-000000000002";
const cdn = "https://cdn.example.test";
const web = "https://www.example.test";
const admin = "https://admin.example.test";
const id = (position) =>
  `bbbbbbbb-0000-4000-8000-${String(position).padStart(12, "0")}`;
const available = Array.from({ length: 51 }, (_, index) => ({
  id: id(index + 1),
  version: 1,
  sha256: "a".repeat(64),
  width: 960,
  height: 1440,
  source_url: "https://unpublished.example.test/source",
}));
const startsAt = "2026-12-03T16:00:00.000Z";
const endsAt = "2026-12-04T16:00:00Z";
const challengePage = Array.from({ length: 51 }, (_, index) => ({
  id: id(51 - index),
  startsAt,
  endsAt,
  grid: "2x3",
  status: "available",
}));
const calls = [];
const fixtureExpiry = Math.floor(Date.now() / 1000) + 3600;
let apiOrigin;
let supabaseOrigin;
let apiServer;
let supabaseServer;
let fault;

function listen(handle) {
  const server = createServer(handle);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve([server, `http://127.0.0.1:${server.address().port}`]),
    );
  });
}

function token(overrides = {}, secret = "test-only-fixture-signing-material") {
  const json = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = json({
    sub: actor,
    iss: `${supabaseOrigin}/auth/v1`,
    exp: fixtureExpiry,
    aud: "authenticated",
    role: "authenticated",
    is_anonymous: true,
    ...overrides,
  });
  const unsigned = `${json({ alg: "HS256", typ: "JWT" })}.${payload}`;
  return `${unsigned}.${createHmac("sha256", secret).update(unsigned).digest("base64url")}`;
}

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

before(async () => {
  [supabaseServer, supabaseOrigin] = await listen(async (request, response) => {
    const url = new URL(request.url, supabaseOrigin);
    const call = { url, headers: request.headers, method: request.method };
    calls.push(call);
    if (request.headers.apikey !== "sb_publishable_fixture")
      return send(response, 403, {});
    if (url.pathname === "/rest/v1/rpc/puzivo_identity_bootstrap") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      call.body = JSON.parse(Buffer.concat(chunks));
      if (fault === "bootstrap-rate-limit")
        return send(response, 200, { status: 429 });
      return send(response, 200, {
        status: 200,
        body: {
          id: fault === "wrong-bootstrap-subject" ? other : actor,
          playerNumber: "42",
          nickname: null,
          locale: "en",
          rankingCountry: null,
          accountType: "guest",
        },
      });
    }
    if (url.pathname === "/rest/v1/rpc/puzivo_ad_delivery") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      call.body = JSON.parse(Buffer.concat(chunks));
      return send(
        response,
        200,
        fault === "unexpected-ad"
          ? { status: 200, body: { channel: "native" } }
          : { status: 204 },
      );
    }
    if (url.pathname === "/rest/v1/rpc/puzivo_ad_campaign_action") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      call.body = JSON.parse(Buffer.concat(chunks));
      if (call.body.action_name === "list") {
        const campaign = {
          id: id(1),
          name: "Campaign",
          status: "draft",
          currency: "KWD",
          version: 2,
          budgetMinor: "9223372036854775",
          spentMilliMinor: "0",
        };
        return send(response, 200, {
          status: 200,
          body: [
            fault === "campaign-private-row"
              ? { ...campaign, internalActor: other }
              : campaign,
          ],
        });
      }
      return send(response, 200, {
        status: 200,
        body: { id: id(1), status: "draft" },
      });
    }
    if (url.pathname === "/rest/v1/rpc/puzivo_league_action") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      call.body = JSON.parse(Buffer.concat(chunks));
      if (call.body.action_name === "roster") {
        const member = {
          memberId: id(2),
          playerNumber: "28",
          nickname: "Guest",
          role: "member",
        };
        const body =
          fault === "league-private-profile"
            ? [{ ...member, profileId: other }]
            : fault === "league-duplicate-member"
              ? [member, member]
              : [member];
        return send(response, 200, { status: 200, body });
      }
      return send(response, 200, {
        status: 200,
        body: {
          id: id(1),
          name: "Picture circle",
          role: "member",
          cadence: "weekly",
        },
      });
    }
    if (url.pathname === "/rest/v1/rpc/puzivo_private_sharing") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      call.body = JSON.parse(Buffer.concat(chunks));
      if (fault === "sharing-upstream-error")
        return send(response, 500, { message: "secret SQL details" });
      if (fault === "sharing-payload-leak")
        return send(response, 200, {
          status: 200,
          body: {
            id: id(1),
            status: "pending",
            expiresAt: endsAt,
            ownerId: other,
          },
        });
      if (call.body.action_name === "redeem")
        return send(response, 200, {
          status: 200,
          body: { puzzleId: id(1), grantId: id(2), expiresAt: endsAt },
        });
      return send(response, 200, {
        status: 200,
        body: {
          id: fault === "sharing-wrong-id" ? id(2) : id(1),
          status: "ready",
          expiresAt: endsAt,
        },
      });
    }
    if (url.pathname === "/rest/v1/puzivo_catalog_public") {
      if (fault === "catalog-down")
        return send(response, 503, { db: "internal fixture details" });
      if (fault === "catalog-invalid")
        return send(response, 200, [{ ...available[0], height: 960 }]);
      if (fault === "catalog-too-large")
        return send(response, 200, { details: "x".repeat(67_000) });
      const afterId = url.searchParams.get("id")?.slice(3) ?? "";
      return send(
        response,
        200,
        available.filter(({ id: value }) => value > afterId),
      );
    }
    if (url.pathname === "/rest/v1/puzivo_bootstrap_public") {
      return send(response, 200, [
        {
          configVersion: 1,
          catalogVersion: "b".repeat(32),
          supportedLocales: fault === "invalid-locales" ? ["en", "en"] : ["en"],
          adCountry: "AZ",
        },
      ]);
    }
    if (url.pathname === "/rest/v1/puzivo_countries_public") {
      return send(response, 200, [
        {
          code: "AQ",
          region: null,
          countryCount: 2,
          geoVersion: "m49-2026-12-04",
        },
        {
          code: "AZ",
          region: "ASIA",
          countryCount: fault === "truncated-registry" ? 3 : 2,
          geoVersion: fault === "mixed-registry" ? "other" : "m49-2026-12-04",
        },
      ]);
    }
    if (url.pathname === "/rest/v1/puzivo_challenges_self") {
      if (fault === "unsorted-challenges")
        return send(response, 200, challengePage.toReversed());
      return send(
        response,
        200,
        url.searchParams.has("or") ? challengePage.slice(50) : challengePage,
      );
    }
    if (url.pathname === "/rest/v1/puzivo_session_results_self") {
      const sessionId = url.searchParams.get("sessionId")?.slice(3);
      if (fault === "empty-result") return send(response, 200, []);
      return send(response, 200, [
        {
          sessionId: fault === "wrong-result" ? other : sessionId,
          id: id(52),
          status: fault === "pending-with-points" ? "pending" : "accepted",
          elapsedMs: 2000,
          points: 800,
        },
      ]);
    }
    if (url.pathname === "/auth/v1/user") {
      if (request.headers.authorization !== `Bearer ${token()}`) {
        return send(response, 401, { error: "test signature rejection" });
      }
      if (fault === "auth-down") return send(response, 503, {});
      return send(response, 200, {
        id: actor,
        email: "never-return@example.test",
      });
    }
    if (url.pathname === "/rest/v1/puzivo_profile_self") {
      if (fault === "profile-empty") return send(response, 200, []);
      const profile = {
        id: fault === "wrong-profile" ? other : actor,
        playerNumber: "9007199254740993",
        nickname: "Traveler",
        locale: "en",
        rankingCountry: null,
        accountType: "guest",
        email: "never-return@example.test",
      };
      return send(response, 200, [profile]);
    }
    return send(response, 404, {});
  });
  [apiServer, apiOrigin] = await listen(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await worker.fetch(
        new Request(new URL(request.url, apiOrigin), {
          method: request.method,
          headers: request.headers,
          ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
        }),
        {
          SUPABASE_URL: supabaseOrigin,
          SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
          CATALOG_CDN_URL: cdn,
          WEB_ORIGIN: web,
          ADMIN_WEB_ORIGIN: admin,
        },
      );
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
    } catch (error) {
      send(response, 500, { error: String(error) });
    }
  });
});

test("private writes require bounded exact JSON and valid idempotency keys", async () => {
  const route = new URL("/v1/private-puzzles", apiOrigin);
  const headers = {
    authorization: `Bearer ${token()}`,
    "content-type": "application/json",
  };
  const draft = {
    assetId: id(1),
    grid: "2x3",
    leagueId: null,
    shareConsent: true,
  };
  const response = await fetch(route, {
    method: "POST",
    headers,
    body: JSON.stringify(draft),
  });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
  for (const body of [
    JSON.stringify({ ...draft, shareConsent: false }),
    JSON.stringify({ ...draft, ownerId: other }),
    JSON.stringify(draft) + " ".repeat(2050),
  ]) {
    const invalid = await fetch(route, {
      method: "POST",
      headers: { ...headers, "idempotency-key": "create" },
      body,
    });
    assert.equal(invalid.status, 400);
  }
  assert.ok(calls.every(({ url }) => url.pathname === "/auth/v1/user"));
});

test("redeem forwards only the token digest and preserves the verified session", async () => {
  const opaque = "test-token-with-no-storage-value";
  const bearer = `Bearer ${token()}`;
  const response = await fetch(
    new URL("/v1/private-puzzles/invites/redeem", apiOrigin),
    {
      method: "POST",
      headers: {
        authorization: bearer,
        "content-type": "application/json",
        "idempotency-key": "redeem",
      },
      body: JSON.stringify({ token: opaque }),
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal((await response.json()).puzzleId, id(1));
  assert.equal(calls.length, 2);
  assert.equal(calls[1].headers.authorization, bearer);
  assert.equal(calls[1].method, "POST");
  assert.deepEqual(calls[1].body, {
    action_name: "redeem",
    args: { tokenHash: createHash("sha256").update(opaque).digest("hex") },
    request_key: "redeem",
  });
});

test("private read fails closed on unexpected upstream fields, IDs and errors", async () => {
  const route = new URL(`/v1/private-puzzles/${id(1)}/status`, apiOrigin);
  for (const mode of [
    "sharing-payload-leak",
    "sharing-wrong-id",
    "sharing-upstream-error",
  ]) {
    fault = mode;
    const response = await fetch(route, {
      headers: { authorization: `Bearer ${token()}` },
    });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.code, "unavailable");
    assert.deepEqual(Object.keys(body).sort(), [
      "code",
      "message",
      "requestId",
    ]);
  }
});

test("private CORS allows only the configured origin and route methods", async () => {
  const route = new URL(`/v1/private-puzzles/${id(1)}`, apiOrigin);
  const preflight = (origin, method) =>
    fetch(route, {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": method },
    });
  const accepted = await preflight(web, "DELETE");
  assert.equal(accepted.status, 204);
  assert.equal(accepted.headers.get("access-control-allow-origin"), web);
  assert.equal(
    accepted.headers.get("access-control-allow-methods"),
    "GET, DELETE",
  );
  assert.match(
    accepted.headers.get("access-control-allow-headers"),
    /Idempotency-Key/,
  );
  assert.equal((await preflight(web, "POST")).status, 403);
  assert.equal(
    (await preflight("https://other.example.test", "DELETE")).status,
    403,
  );
  assert.equal(calls.length, 0);
});

beforeEach(() => {
  calls.length = 0;
  fault = undefined;
});

after(async () => {
  await Promise.all(
    [apiServer, supabaseServer].map(
      (server) => new Promise((resolve) => server.close(resolve)),
    ),
  );
});

test("generated client pages published catalog over HTTP from the public projection", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const first = (
    await client.GET("/catalog", {
      headers: { Authorization: "Bearer ignored" },
    })
  ).data;
  assert.equal(first.items.length, 50);
  assert.deepEqual(first.items[0], {
    id: id(1),
    version: 1,
    sha256: "a".repeat(64),
    width: 960,
    height: 1440,
    imageUrl: `${cdn}/catalog/${id(1)}/1/${"a".repeat(64)}.webp`,
  });
  assert.equal(calls[0].headers.authorization, undefined);
  assert.equal(calls[0].url.searchParams.get("limit"), "51");
  const second = (
    await client.GET("/catalog", {
      params: { query: { cursor: first.cursor } },
    })
  ).data;
  assert.deepEqual(
    second.items.map((item) => item.id),
    [id(51)],
  );
  assert.equal(second.cursor, null);
  assert.equal(calls[1].url.searchParams.get("id"), `gt.${id(50)}`);
});

test("generated client receives an opaque league membership ID and private headers", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const result = await client.GET("/leagues/{id}/members", {
    params: { path: { id: id(1) }, query: { cursor: `v1.${id(1)}` } },
    headers: { authorization: `Bearer ${token()}` },
  });
  assert.equal(result.response.status, 200);
  assert.equal(
    result.response.headers.get("cache-control"),
    "private, no-store",
  );
  assert.deepEqual(result.data, {
    items: [
      {
        memberId: id(2),
        playerNumber: "28",
        nickname: "Guest",
        role: "member",
      },
    ],
    cursor: null,
  });
  assert.deepEqual(calls[1].body, {
    action_name: "roster",
    args: { id: id(1), after: id(1) },
    request_key: null,
  });
});

test("identity bootstrap binds the verified session and validates the returned subject", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const headers = {
    authorization: `Bearer ${token()}`,
    "idempotency-key": "initialize",
  };
  const body = { installationId: id(7), locale: "en-GB" };
  const result = await client.POST("/identity/bootstrap", { headers, body });
  assert.equal(result.response.status, 200);
  assert.equal(
    result.response.headers.get("cache-control"),
    "private, no-store",
  );
  assert.equal(result.data.id, actor);
  assert.deepEqual(calls[1].body, {
    installation_id: id(7),
    requested_locale: "en-GB",
    request_key: "initialize",
  });
  assert.equal(calls[1].headers.authorization, headers.authorization);
  fault = "wrong-bootstrap-subject";
  assert.equal(
    (await client.POST("/identity/bootstrap", { headers, body })).response
      .status,
    503,
  );
});

test("identity bootstrap rejects client-selected identity and country fields", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const response = await client.POST("/identity/bootstrap", {
    headers: {
      authorization: `Bearer ${token()}`,
      "idempotency-key": "initialize",
    },
    body: {
      installationId: id(7),
      locale: "en",
      userId: other,
      rankingCountry: "AZ",
    },
  });
  assert.equal(response.response.status, 400);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/auth/v1/user");
});

test("generated client receives a correlated rate error and browser-visible retry delay", async () => {
  fault = "bootstrap-rate-limit";
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const result = await client.POST("/identity/bootstrap", {
    headers: {
      Authorization: `Bearer ${token()}`,
      "Idempotency-Key": "boot-limit",
      Origin: web,
    },
    body: { installationId: id(12), locale: "en" },
  });
  assert.equal(result.response.status, 429);
  assert.equal(result.response.headers.get("retry-after"), "60");
  assert.match(
    result.response.headers.get("access-control-expose-headers"),
    /Retry-After/,
  );
  assert.equal(
    result.response.headers.get("x-request-id"),
    result.error.requestId,
  );
  assert.equal(result.error.code, "rate_limited");
});

test("campaign list exposes version and exact decimal strings through the generated client", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const headers = { authorization: `Bearer ${token()}` };
  const response = await client.GET("/admin/campaigns", { headers });
  assert.equal(
    response.response.headers.get("cache-control"),
    "private, no-store",
  );
  assert.deepEqual(response.data, {
    items: [
      {
        id: id(1),
        name: "Campaign",
        status: "draft",
        currency: "KWD",
        version: 2,
        budgetMinor: "9223372036854775",
        spentMilliMinor: "0",
      },
    ],
    cursor: null,
  });
  fault = "campaign-private-row";
  assert.equal(
    (await client.GET("/admin/campaigns", { headers })).response.status,
    503,
  );
});

test("campaign updates reject numeric money and invalid payload fields before the RPC", async () => {
  const route = new URL(`/v1/admin/campaigns/${id(1)}`, apiOrigin);
  const headers = {
    authorization: `Bearer ${token()}`,
    "content-type": "application/json",
    "idempotency-key": "patch",
  };
  for (const entry of [
    { expectedVersion: 1, totalBudgetMinor: 200 },
    { expectedVersion: 1, totalBudgetMinor: "9223372036854776" },
    { expectedVersion: 1, spentMilliMinor: "0" },
    { expectedVersion: 1, includeCountries: ["AZ", "AZ"] },
  ]) {
    assert.equal(
      (
        await fetch(route, {
          method: "PATCH",
          headers,
          body: JSON.stringify(entry),
        })
      ).status,
      400,
    );
  }
  assert.ok(calls.every((call) => call.url.pathname === "/auth/v1/user"));
  const valid = await fetch(route, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      expectedVersion: 1,
      totalBudgetMinor: "9223372036854775",
    }),
  });
  assert.equal(valid.status, 200);
  assert.equal(
    calls.at(-1).body.args.changes.totalBudgetMinor,
    "9223372036854775",
  );
});

test("disabled advertising discards client geo and rejects unexpected payloads", async () => {
  const route = new URL("/v1/ads/decision", apiOrigin);
  const decide = () =>
    fetch(route, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token()}`,
        "content-type": "application/json",
        "idempotency-key": "decision",
        "cf-ipcountry": "AZ",
      },
      body: JSON.stringify({ opportunityId: id(1), locale: "az" }),
    });
  const disabled = await decide();
  assert.equal(disabled.status, 204);
  assert.equal(await disabled.text(), "");
  assert.equal(disabled.headers.get("cache-control"), "private, no-store");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body, {});
  assert.equal(calls[1].headers["cf-ipcountry"], undefined);
  fault = "unexpected-ad";
  assert.equal((await decide()).status, 503);
});

test("campaign CORS uses the configured admin origin", async () => {
  const route = new URL(`/v1/admin/campaigns/${id(1)}`, apiOrigin);
  const preflight = (origin) =>
    fetch(route, {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": "PATCH" },
    });
  assert.equal((await preflight(web)).status, 403);
  const allowed = await preflight(admin);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("access-control-allow-origin"), admin);
  assert.equal(allowed.headers.get("access-control-allow-methods"), "PATCH");
  assert.equal(calls.length, 0);
});

test("league page validation rejects invalid requests and unexpected upstream member fields", async () => {
  const route = new URL(`/v1/leagues/${id(1)}/members`, apiOrigin);
  const headers = { authorization: `Bearer ${token()}` };
  for (const query of [
    "?cursor=bad",
    `?cursor=v1.${id(1)}&cursor=v1.${id(2)}`,
    "?playerId=not-supported",
  ]) {
    assert.equal((await fetch(new URL(query, route), { headers })).status, 400);
  }
  assert.equal(calls.length, 0);
  for (const problem of ["league-private-profile", "league-duplicate-member"]) {
    fault = problem;
    const response = await fetch(route, { headers });
    assert.equal(response.status, 503);
    const error = await response.json();
    assert.equal(error.code, "unavailable");
    assert.deepEqual(Object.keys(error).sort(), [
      "code",
      "message",
      "requestId",
    ]);
  }
});

test("league invite tokens are hashed before the RPC and PATCH preflight is scoped", async () => {
  const opaque = "fixture-opaque-league-invite";
  const bearer = `Bearer ${token()}`;
  const response = await fetch(new URL("/v1/invites/redeem", apiOrigin), {
    method: "POST",
    headers: {
      authorization: bearer,
      "content-type": "application/json",
      "idempotency-key": "claim",
    },
    body: JSON.stringify({ token: opaque }),
  });
  assert.equal(response.status, 200);
  assert.equal(calls[1].headers.authorization, bearer);
  assert.deepEqual(calls[1].body, {
    action_name: "redeem",
    args: { tokenHash: createHash("sha256").update(opaque).digest("hex") },
    request_key: "claim",
  });
  const member = new URL(`/v1/leagues/${id(1)}/members/${id(2)}`, apiOrigin);
  const preflight = (origin, method) =>
    fetch(member, {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": method },
    });
  const accepted = await preflight(web, "PATCH");
  assert.equal(accepted.status, 204);
  assert.equal(
    accepted.headers.get("access-control-allow-methods"),
    "PATCH, DELETE",
  );
  assert.equal((await preflight(web, "POST")).status, 403);
  assert.equal(
    (await preflight("https://other.example.test", "PATCH")).status,
    403,
  );
});

test("invalid catalog queries are rejected before any upstream request", async () => {
  for (const query of [
    "cursor=wrong",
    "country=AZ",
    `cursor=v1.${id(1)}&cursor=v1.${id(2)}`,
  ]) {
    const response = await fetch(`${apiOrigin}/v1/catalog?${query}`);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_cursor");
  }
  assert.equal(calls.length, 0);
});

test("catalog failures never disclose upstream error data or return a fake empty page", async () => {
  for (const scenario of [
    "catalog-down",
    "catalog-invalid",
    "catalog-too-large",
  ]) {
    fault = scenario;
    const response = await fetch(`${apiOrigin}/v1/catalog`);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.deepEqual(Object.keys(body), ["code", "message", "requestId"]);
    assert.equal(body.requestId, response.headers.get("x-request-id"));
  }
});

test("profile requires verified caller and returns only their private profile", async () => {
  const auth = `Bearer ${token()}`;
  const response = await fetch(`${apiOrigin}/v1/profile`, {
    headers: { Authorization: auth, Origin: web },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), web);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    id: actor,
    playerNumber: "9007199254740993",
    nickname: "Traveler",
    locale: "en",
    rankingCountry: null,
    accountType: "guest",
  });
  assert.deepEqual(
    calls.map(({ url, headers }) => [url.pathname, headers.authorization]),
    [
      ["/auth/v1/user", auth],
      ["/rest/v1/puzivo_profile_self", auth],
    ],
  );
});

test("invalid session, issuer, expiry, and client-selected profile fail closed", async () => {
  for (const authorization of [
    undefined,
    "Bearer malformed",
    `Bearer ${token({ exp: 1 })}`,
    `Bearer ${token({ iss: "https://wrong.example.test/auth/v1" })}`,
    `Bearer ${token({ role: "service_role" })}`,
  ]) {
    const response = await fetch(`${apiOrigin}/v1/profile`, {
      headers: authorization ? { Authorization: authorization } : {},
    });
    assert.equal(response.status, 401);
  }
  const spoof = await fetch(`${apiOrigin}/v1/profile?id=${other}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  assert.equal(spoof.status, 400);
  assert.equal(calls.length, 0);
  const forged = await fetch(`${apiOrigin}/v1/profile`, {
    headers: {
      Authorization: `Bearer ${token({}, "different test signature")}`,
    },
  });
  assert.equal(forged.status, 401);
  assert.deepEqual(
    calls.map(({ url }) => url.pathname),
    ["/auth/v1/user"],
  );
});

test("profile refuses cross-user responses and maps an unavailable profile without metadata", async () => {
  for (const [scenario, status] of [
    ["wrong-profile", 503],
    ["profile-empty", 404],
    ["auth-down", 503],
  ]) {
    fault = scenario;
    const response = await fetch(`${apiOrigin}/v1/profile`, {
      headers: { Authorization: `Bearer ${token()}` },
    });
    assert.equal(response.status, status);
    assert.equal((await response.json()).id, undefined);
  }
});

test("CORS preflight is scoped to the configured site and read methods", async () => {
  for (const [caller, status] of [
    [web, 204],
    ["https://elsewhere.example.test", 403],
  ]) {
    const response = await fetch(`${apiOrigin}/v1/profile`, {
      method: "OPTIONS",
      headers: { Origin: caller, "Access-Control-Request-Method": "GET" },
    });
    assert.equal(response.status, status);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      status === 204 ? web : null,
    );
  }
  assert.equal(
    (await fetch(`${apiOrigin}/v1/profile`, { method: "PUT" })).status,
    405,
  );
  const mutation = await fetch(`${apiOrigin}/v1/profile`, {
    method: "OPTIONS",
    headers: { Origin: web, "Access-Control-Request-Method": "PATCH" },
  });
  assert.equal(mutation.status, 204);
  assert.equal(
    mutation.headers.get("access-control-allow-methods"),
    "GET, PATCH",
  );
  assert.match(
    mutation.headers.get("access-control-allow-headers"),
    /Idempotency-Key/,
  );
  assert.equal(calls.length, 0);
});

test("bootstrap and geography ignore authorization and supplied country hints", async () => {
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const headers = {
    Authorization: "Bearer ignored",
    "CF-IPCountry": "AZ",
    "X-Player-Country": "US",
  };
  const bootstrap = await client.GET("/bootstrap", { headers });
  assert.deepEqual(bootstrap.data, {
    configVersion: 1,
    catalogVersion: "b".repeat(32),
    supportedLocales: ["en"],
    adCountry: null,
  });
  assert.deepEqual((await client.GET("/countries", { headers })).data, {
    items: [
      { code: "AQ", region: null },
      { code: "AZ", region: "ASIA" },
    ],
    geoVersion: "m49-2026-12-04",
  });
  assert.ok(
    calls.every(
      ({ headers: supplied }) =>
        !supplied.authorization && !supplied["cf-ipcountry"],
    ),
  );
});

test("invalid bootstrap and mixed geography data fail closed", async () => {
  for (const [path, scenario] of [
    ["bootstrap", "invalid-locales"],
    ["countries", "mixed-registry"],
    ["countries", "truncated-registry"],
  ]) {
    fault = scenario;
    assert.equal((await fetch(`${apiOrigin}/v1/${path}`)).status, 503);
    assert.equal(
      (await fetch(`${apiOrigin}/v1/${path}?country=AZ`)).status,
      400,
    );
  }
});

test("challenge cursors preserve tie order and reject malformed requests before auth", async () => {
  const auth = { Authorization: `Bearer ${token()}` };
  for (const cursor of ["v1.bad", `v1.2026-02-31T16:00:00.000Z.${id(2)}`]) {
    assert.equal(
      (
        await fetch(`${apiOrigin}/v1/challenges?cursor=${cursor}`, {
          headers: auth,
        })
      ).status,
      400,
    );
  }
  assert.equal(calls.length, 0);
  const client = createPuzivoClient(`${apiOrigin}/v1`);
  const first = (await client.GET("/challenges", { headers: auth })).data;
  assert.equal(first.items.length, 50);
  assert.equal(first.cursor, `v1.${startsAt}.${id(2)}`);
  const second = (
    await client.GET("/challenges", {
      headers: auth,
      params: { query: { cursor: first.cursor } },
    })
  ).data;
  assert.deepEqual(
    second.items.map((row) => row.id),
    [id(1)],
  );
  assert.equal(second.cursor, null);
  assert.equal(
    calls.at(-1).url.searchParams.get("or"),
    `(startsAt.lt.${startsAt},and(startsAt.eq.${startsAt},id.lt.${id(2)}))`,
  );
  fault = "unsorted-challenges";
  assert.equal(
    (await client.GET("/challenges", { headers: auth })).response.status,
    503,
  );
});

test("official result rejects unwanted metrics and verifies the requested session", async () => {
  const endpoint = `${apiOrigin}/v1/sessions/${id(1)}/result`;
  const headers = { Authorization: `Bearer ${token()}` };
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal(
    (await fetch(`${apiOrigin}/v1/sessions/not-an-id/result`, { headers }))
      .status,
    400,
  );
  assert.equal(calls.length, 0);
  const response = await fetch(endpoint, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    id: id(52),
    status: "accepted",
    elapsedMs: 2000,
    points: 800,
  });
  for (const [scenario, status] of [
    ["wrong-result", 503],
    ["pending-with-points", 503],
    ["empty-result", 404],
  ]) {
    fault = scenario;
    assert.equal((await fetch(endpoint, { headers })).status, status);
  }
});
