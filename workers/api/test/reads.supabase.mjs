import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import worker from "../dist/index.js";

const [gatewayOrigin, restOrigin, authOrigin, database] = process.argv.slice(2);
const gateway = new URL(gatewayOrigin);
const env = {
  SUPABASE_URL: gateway.origin,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_integration",
  CATALOG_CDN_URL: "https://cdn.example.test",
};

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, gateway.origin);
    const headers = new Headers();
    if (incoming.headers.authorization)
      headers.set("authorization", incoming.headers.authorization);
    const method = incoming.method;
    let response;
    if (url.pathname.startsWith("/v1/")) {
      response = await worker.fetch(new Request(url, { method, headers }), env);
    } else {
      const auth = url.pathname.startsWith("/auth/v1/");
      assert.ok(auth || url.pathname.startsWith("/rest/v1/"));
      const upstream = new URL(
        url.pathname.slice("/auth/v1".length) + url.search,
        auth ? authOrigin : restOrigin,
      );
      response = await fetch(upstream, { method, headers });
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

  const tampered = await fetch(new URL("/v1/profile", gateway), {
    headers: {
      authorization: `Bearer ${first.bearer.slice(0, first.bearer.lastIndexOf(".") + 1)}invalidsignature`,
    },
  });
  assert.equal(tampered.status, 401);
  console.log(
    "Catalog, authenticated own-profile, cross-user denial and signature rejection passed with local Supabase Auth and PostgREST.",
  );
} finally {
  await new Promise((resolve) => server.close(resolve));
}
