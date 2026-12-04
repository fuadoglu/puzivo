import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { createPuzivoClient } from "@puzivo/api-client";
import worker from "../dist/index.js";

const actor = "aaaaaaaa-0000-4000-8000-000000000001";
const other = "aaaaaaaa-0000-4000-8000-000000000002";
const cdn = "https://cdn.example.test";
const web = "https://www.example.test";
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
  [supabaseServer, supabaseOrigin] = await listen((request, response) => {
    const url = new URL(request.url, supabaseOrigin);
    calls.push({ url, headers: request.headers });
    if (request.headers.apikey !== "sb_publishable_fixture")
      return send(response, 403, {});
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
      const result = await worker.fetch(
        new Request(new URL(request.url, apiOrigin), {
          method: request.method,
          headers: request.headers,
        }),
        {
          SUPABASE_URL: supabaseOrigin,
          SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
          CATALOG_CDN_URL: cdn,
          WEB_ORIGIN: web,
        },
      );
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
    } catch (error) {
      send(response, 500, { error: String(error) });
    }
  });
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
    (await fetch(`${apiOrigin}/v1/profile`, { method: "PATCH" })).status,
    405,
  );
  assert.equal(calls.length, 0);
});
