import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import worker from "../dist/index.js";
import { checkAdvertising } from "./advertising.supabase.mjs";
import { checkAuthorizationMatrix } from "./authorization.supabase.mjs";
import { checkCatalogPublication } from "./catalog-publication.supabase.mjs";
import { checkControlCenter } from "./control-center.supabase.mjs";
import { checkIdentity } from "./identity.supabase.mjs";
import { checkLeagues } from "./leagues.supabase.mjs";
import { checkModeration } from "./moderation.supabase.mjs";
import { checkPrivateSharing } from "./private-sharing.supabase.mjs";
import { checkRanked } from "./ranked.supabase.mjs";

const [gatewayOrigin, restOrigin, authOrigin, database] = process.argv.slice(2);
const gateway = new URL(gatewayOrigin);
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const signingSecret = process.env.PUZIVO_TEST_JWT_SECRET;
assert.ok(
  signingSecret,
  "disposable Supabase test requires its ephemeral JWT signer",
);
const servicePayload = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 1800 })}`;
const serviceSignature = createHmac("sha256", signingSecret)
  .update(servicePayload)
  .digest("base64url");
const env = {
  SUPABASE_URL: gateway.origin,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_integration",
  SUPABASE_RANKED_SECRET_KEY: `${servicePayload}.${serviceSignature}`,
  RANKED_NONCE_SECRET: randomBytes(32).toString("hex"),
  CATALOG_CDN_URL: "https://cdn.example.test",
  ADMIN_WEB_ORIGIN: "https://admin.example.test",
  WEB_ORIGIN: "https://play.example.test",
};

const catalogObjects = new Map();
function workerRequest(path, country, headers, method = "GET") {
  const request = new Request(new URL(path, gateway), { method, headers });
  if (country) Object.defineProperty(request, "cf", { value: { country } });
  return worker.fetch(request, {
    ...env,
    CATALOG_ORIGIN: {
      async get(key) {
        const bytes = catalogObjects.get(key);
        return bytes
          ? { body: new Response(bytes).body, size: bytes.length }
          : null;
      },
    },
  });
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, gateway.origin);
    const headers = new Headers();
    for (const key of [
      "authorization",
      "content-type",
      "idempotency-key",
      "origin",
      "access-control-request-method",
    ]) {
      const value = incoming.headers[key];
      if (typeof value === "string") headers.set(key, value);
    }
    const method = incoming.method;
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const options = {
      method,
      headers,
      ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
    };
    let response;
    if (url.pathname.startsWith("/v1/")) {
      response = await worker.fetch(new Request(url, options), env);
    } else {
      const auth = url.pathname.startsWith("/auth/v1/");
      assert.ok(auth || url.pathname.startsWith("/rest/v1/"));
      const upstream = new URL(
        url.pathname.slice("/auth/v1".length) + url.search,
        auth ? authOrigin : restOrigin,
      );
      response = await fetch(upstream, options);
    }
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  } catch {
    outgoing.writeHead(502);
    outgoing.end();
  }
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(Number(gateway.port), gateway.hostname, resolve);
});

try {
  const sessions = [];
  for (let i = 0; i < 2; i++) {
    const response = await fetch(new URL("/signup", authOrigin), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(
      response.status,
      200,
      "disposable Supabase Auth should issue an anonymous session",
    );
    const { access_token: bearer, user } = await response.json();
    assert.match(user.id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    assert.equal(typeof bearer, "string");
    sessions.push({ bearer, id: user.id });
  }
  assert.notEqual(sessions[0].id, sessions[1].id);
  const assetId = "aaaaaaaa-0000-4000-8000-000000000001";
  const hiddenId = "aaaaaaaa-0000-4000-8000-000000000002";
  const fixtureId = (slot) =>
    `bbbb0003-0000-4000-8000-${String(slot).padStart(12, "0")}`;
  const seed = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      database,
      "psql",
      "-XqAt",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    {
      input: `
      INSERT INTO puzivo.profiles (id,nickname) VALUES ('${sessions[0].id}','First guest'), ('${sessions[1].id}','Second guest');
      INSERT INTO puzivo.catalog_revisions
        (asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at)
      VALUES
        ('${assetId}',1,repeat('a',64),960,1440,'https://example.test/photo','fixture','fixture',true,'published',now()),
        ('${hiddenId}',1,repeat('b',64),960,1440,'https://example.test/photo','fixture','fixture',true,'draft',NULL);
      INSERT INTO puzivo.official_puzzles VALUES
        ('${fixtureId(0)}','${assetId}',1,'2x3',19,'xorshift32-fy-v1','ranked-v1');
      INSERT INTO puzivo.official_challenges (id,puzzle_id,starts_at,ends_at,reference_ms,state)
      SELECT ('bbbb0003-0000-4000-8000-' || lpad(slot::text,12,'0'))::uuid,'${fixtureId(0)}',
        CASE WHEN slot < 52 THEN now() - interval '1 hour'
             WHEN slot = 52 THEN now() - interval '2 hours'
             ELSE now() + interval '1 hour' END,now()+interval '2 hours',3000,'published'
      FROM generate_series(1,53) AS fixture(slot);
      INSERT INTO puzivo.official_sessions (id,player_id,challenge_id,nonce_hash,started_at,expires_at)
      VALUES ('${fixtureId(61)}','${sessions[0].id}','${fixtureId(51)}',repeat('a',64),now(),now()+interval '15 minutes'),
             ('${fixtureId(62)}','${sessions[1].id}','${fixtureId(51)}',repeat('b',64),now(),now()+interval '15 minutes');
      INSERT INTO puzivo.official_results (id,session_id,status,elapsed_ms,points,transposition_cost)
      VALUES ('${fixtureId(71)}','${fixtureId(61)}','accepted',3400,882,4),
             ('${fixtureId(72)}','${fixtureId(62)}','pending',NULL,NULL,NULL);
    `,
      encoding: "utf8",
    },
  );
  assert.equal(seed.status, 0, seed.stderr);

  const catalog = await fetch(new URL("/v1/catalog", gateway));
  assert.equal(catalog.status, 200);
  assert.deepEqual(
    (await catalog.json()).items.map(({ id }) => id),
    [assetId],
  );

  for (const session of sessions) {
    const response = await fetch(new URL("/v1/profile", gateway), {
      headers: { authorization: `Bearer ${session.bearer}` },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const profile = await response.json();
    assert.equal(profile.id, session.id);
    assert.equal(profile.accountType, "guest");
  }

  const [first, second] = sessions;
  const crossUser = await fetch(
    new URL(`/puzivo_profile_self?id=eq.${second.id}`, restOrigin),
    {
      headers: { authorization: `Bearer ${first.bearer}` },
    },
  );
  assert.equal(crossUser.status, 200);
  assert.deepEqual(await crossUser.json(), []);

  const bootstrap = await fetch(new URL("/v1/bootstrap", gateway), {
    headers: { "cf-ipcountry": "AZ", authorization: "Bearer discarded" },
  });
  assert.equal(bootstrap.status, 200);
  const config = await bootstrap.json();
  assert.equal(config.adCountry, null);
  assert.deepEqual(config.supportedLocales, ["en"]);
  assert.match(config.catalogVersion, /^[a-f0-9]{32}$/);

  const geography = await fetch(new URL("/v1/countries", gateway));
  assert.equal(geography.status, 200);
  const countries = await geography.json();
  assert.equal(countries.geoVersion, "m49-2026-12-04");
  assert.equal(countries.items.length, 249);
  assert.deepEqual(
    countries.items.find(({ code }) => code === "AQ"),
    { code: "AQ", region: null },
  );

  const firstOptions = { headers: { authorization: `Bearer ${first.bearer}` } };
  const secondOptions = {
    headers: { authorization: `Bearer ${second.bearer}` },
  };
  assert.equal((await fetch(new URL("/v1/challenges", gateway))).status, 401);
  const challengeList = await fetch(
    new URL("/v1/challenges", gateway),
    firstOptions,
  );
  assert.equal(challengeList.status, 200);
  const released = await challengeList.json();
  assert.equal(released.items.length, 50);
  assert.equal(released.items[0].id, fixtureId(51));
  assert.equal(released.items[0].status, "completed");
  const nextPage = new URL("/v1/challenges", gateway);
  nextPage.searchParams.set("cursor", released.cursor);
  const continued = await fetch(nextPage, firstOptions);
  assert.equal(continued.status, 200);
  const completeList = await continued.json();
  assert.deepEqual(
    completeList.items.map(({ id }) => id),
    [fixtureId(1), fixtureId(52)],
  );
  assert.equal(completeList.cursor, null);
  const attempted = await fetch(
    new URL("/v1/challenges", gateway),
    secondOptions,
  );
  assert.equal((await attempted.json()).items[0].status, "attempted");

  const ownResult = new URL(`/v1/sessions/${fixtureId(61)}/result`, gateway);
  const result = await fetch(ownResult, firstOptions);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {
    id: fixtureId(71),
    status: "accepted",
    elapsedMs: 3400,
    points: 882,
  });
  assert.equal((await fetch(ownResult, secondOptions)).status, 404);
  const waiting = await fetch(
    new URL(`/v1/sessions/${fixtureId(62)}/result`, gateway),
    secondOptions,
  );
  assert.deepEqual(await waiting.json(), {
    id: fixtureId(72),
    status: "pending",
    elapsedMs: null,
    points: null,
  });
  const protectedView = await fetch(
    new URL(
      `/puzivo_session_results_self?sessionId=eq.${fixtureId(61)}`,
      restOrigin,
    ),
    secondOptions,
  );
  assert.equal(protectedView.status, 200);
  assert.deepEqual(await protectedView.json(), []);

  const tampered = await fetch(new URL("/v1/profile", gateway), {
    headers: {
      authorization: `Bearer ${first.bearer.slice(0, first.bearer.lastIndexOf(".") + 1)}invalidsignature`,
    },
  });
  assert.equal(tampered.status, 401);
  console.log(
    "Bootstrap, countries, catalog, profile, challenge pagination and own-session results passed against local Supabase Auth and PostgREST. Cross-user and invalid-signature reads were denied.",
  );
  await checkPrivateSharing({
    gateway,
    restOrigin,
    authOrigin,
    database,
    owner: first,
    player: second,
  });
  await checkLeagues({
    gateway,
    restOrigin,
    authOrigin,
    database,
    owner: first,
    player: second,
  });
  const roles = await checkAdvertising({
    gateway,
    restOrigin,
    authOrigin,
    database,
    player: first,
  });
  await checkIdentity({ gateway, restOrigin, authOrigin, database });
  await checkModeration({ gateway, restOrigin, authOrigin, database });
  await checkRanked({
    gateway,
    restOrigin,
    authOrigin,
    database,
    fixtureId,
    first,
    second,
  });
  await checkAuthorizationMatrix({
    gateway,
    restOrigin,
    authOrigin,
    database,
    fixtureId,
    first,
    ...roles,
  });
  await checkControlCenter({
    gateway,
    restOrigin,
    authOrigin,
    database,
    guest: first,
    serviceToken: env.SUPABASE_RANKED_SECRET_KEY,
  });
  await checkCatalogPublication({
    gateway,
    authOrigin,
    restOrigin,
    database,
    guest: first,
    workerRequest,
    catalogObjects,
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}
