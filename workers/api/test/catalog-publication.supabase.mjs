import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { constructiveSolution, generateBoard } from "@puzivo/game-engine";
import { localSupabase, withMfa } from "./local-supabase.mjs";

const mediaRequire = createRequire(
  new URL("../../../packages/media-pipeline/package.json", import.meta.url),
);
const sharp = mediaRequire("sharp");
const asset = "00000000-0000-4000-8000-000000080401";
const regional = "00000000-0000-4000-8000-000000080402";
const scheduled = "00000000-0000-4000-8000-000000080403";
const missingReceipt = "00000000-0000-4000-8000-000000080404";
const expiry = "00000000-0000-4000-8000-000000080405";
const puzzle = "00000000-0000-4000-8000-000000080407";
const challenge = "00000000-0000-4000-8000-000000080408";
const adminOrigin = "https://admin.example.test";

export async function checkCatalogPublication({
  gateway,
  authOrigin,
  restOrigin,
  database,
  guest,
  workerRequest,
  catalogObjects,
}) {
  const { sql, signup, status } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  async function staff(name, role) {
    const basic = await signup({
      email: `catalog-${name}@example.test`,
      password: "disposable-catalog-yes-1!",
    });
    sql(`INSERT INTO puzivo.profiles(id) VALUES ('${basic.id}');
      SELECT puzivo.set_control_center_role('${basic.id}', '${role}', true, 'Synthetic publication');`);
    return { basic, strong: await withMfa(authOrigin, basic) };
  }
  const publisher = await staff("content", "content_manager");
  const advertiser = await staff("advertising", "ad_manager");
  const registerFixture = async (id, version, color, countries = "{}") => {
    const encode = (width, height) =>
      sharp({ create: { width, height, channels: 3, background: color } })
        .webp()
        .toBuffer();
    const objects = await Promise.all([encode(1080, 1620), encode(240, 360)]);
    const hashes = objects.map((bytes) =>
      createHash("sha256").update(bytes).digest("hex"),
    );
    const paths = hashes.map(
      (hash) => `/catalog/${id}/${version}/${hash}.webp`,
    );
    for (const [index, path] of paths.entries())
      catalogObjects.set(path.slice(1), objects[index]);
    sql(`SELECT puzivo.stage_catalog_revision('${id}', ${version}, '${hashes[0]}',
      '${hashes[1]}', repeat('a',64), 'https://example.test/curated', 'synthetic',
      'Synthetic fixture', 'Synthetic reviewer', now() - interval '1 day',
      now() + interval '1 day', '${countries}');`);
    return { paths, hashes, objects };
  };
  const [catalogV1, catalogV2, regionalV1, scheduledV1, expiringV1] =
    await Promise.all([
      registerFixture(asset, 1, "#ff9922"),
      registerFixture(asset, 2, "#00ee99"),
      registerFixture(regional, 1, "#00aaa0", "{AZ,TR}"),
      registerFixture(scheduled, 1, "#448880"),
      registerFixture(expiry, 1, "#aabbff"),
    ]);
  sql(`INSERT INTO puzivo.catalog_revisions(asset_id, version, sha256, width, height, source_url, license_key, credit, worldwide)
    VALUES ('${missingReceipt}',1,repeat('1',64),1080,1620,'https://example.test/curated','synthetic','No object',true);`);
  const edit = (id, verb, key, body, actor) =>
    fetch(new URL(`/v1/admin/media/${id}/${verb}`, gateway), {
      method: "POST",
      headers: {
        ...(actor && { authorization: `Bearer ${actor.bearer}` }),
        "content-type": "application/json",
        "idempotency-key": key,
        origin: adminOrigin,
      },
      body: JSON.stringify(body),
    });
  const attempt = async (
    status,
    id,
    verb,
    key,
    body,
    actor = publisher.strong,
  ) => {
    const response = await edit(id, verb, key, body, actor);
    assert.equal(response.status, status, `${verb} ${key}`);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      adminOrigin,
    );
    const responseBody = await response.json();
    if (status === 200)
      assert.deepEqual(responseBody, {
        id,
        status: verb === "publish" ? "accepted" : "completed",
      });
  };
  const list = async (country, headers) => {
    const response = await workerRequest("/v1/catalog", country, headers);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return (await response.json()).items;
  };
  const token = async () =>
    (await (await workerRequest("/v1/bootstrap")).json()).catalogVersion;
  const image = async (status, path, country, headers, method = "GET") => {
    const response = await workerRequest(path, country, headers, method);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    if (status !== 200) return response.body?.cancel();
    assert.equal(response.headers.get("content-type"), "image/webp");
    return Buffer.from(await response.arrayBuffer());
  };
  const baseline = await token();
  assert.ok(!(await list("AZ")).some(({ id }) => id === asset));
  await image(404, catalogV1.paths[0], "AZ");
  await attempt(401, asset, "publish", "publish", { version: 1 }, null);
  for (const actor of [guest, publisher.basic, advertiser.strong])
    await attempt(403, asset, "publish", "publish", { version: 1 }, actor);
  await attempt(400, asset, "publish", "invalid", {
    version: 1,
    startsAt: "invalid",
  });
  await attempt(409, missingReceipt, "publish", "no-receipt", { version: 1 });

  await Promise.all([
    attempt(200, asset, "publish", "publish", { version: 1 }),
    attempt(200, asset, "publish", "publish", { version: 1 }),
  ]);
  await attempt(409, asset, "publish", "publish", { version: 2 });
  await attempt(409, asset, "publish", "publish-v2-while-active", {
    version: 2,
  });
  assert.notEqual(await token(), baseline);
  assert.equal(
    (await list()).find(({ id }) => id === asset)?.sha256,
    catalogV1.hashes[0],
  );
  assert.deepEqual(await image(200, catalogV1.paths[0]), catalogV1.objects[0]);
  assert.deepEqual(await image(200, catalogV1.paths[1]), catalogV1.objects[1]);
  assert.deepEqual(
    await image(200, catalogV1.paths[0], "AZ", {}, "HEAD"),
    Buffer.alloc(0),
  );

  await attempt(200, regional, "publish", "regional", { version: 1 });
  assert.ok((await list("AZ")).some(({ id }) => id === regional));
  assert.ok((await list("TR")).some(({ id }) => id === regional));
  assert.ok(!(await list("US")).some(({ id }) => id === regional));
  assert.ok(
    !(await list(undefined, { "CF-IPCountry": "AZ" })).some(
      ({ id }) => id === regional,
    ),
  );
  await image(404, regionalV1.paths[0], "US");
  await image(404, regionalV1.paths[0], undefined, { "CF-IPCountry": "AZ" });
  assert.deepEqual(
    await image(200, regionalV1.paths[0], "AZ"),
    regionalV1.objects[0],
  );

  const startsAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await attempt(200, scheduled, "publish", "schedule", {
    version: 1,
    startsAt,
  });
  assert.ok(!(await list()).some(({ id }) => id === scheduled));
  await image(404, scheduledV1.paths[0], "AZ");
  await attempt(200, scheduled, "archive", "cancel", { version: 1 });
  assert.equal(
    sql(
      `SELECT archived_at < published_at FROM puzivo.catalog_revisions WHERE asset_id = '${scheduled}';`,
    ),
    "t",
  );

  await attempt(200, expiry, "publish", "expiring", { version: 1 });
  sql(`UPDATE puzivo.catalog_revisions SET published_at = now() - interval '1 day',
      rights_expires_at = now() - interval '1 second' WHERE asset_id = '${expiry}';`);
  assert.ok(!(await list()).some(({ id }) => id === expiry));
  await image(404, expiringV1.paths[0]);

  sql(`INSERT INTO puzivo.official_puzzles VALUES ('${puzzle}', '${asset}', 1, '2x3', 42,
      'xorshift32-fy-v1', 'ranked-v1');
    INSERT INTO puzivo.official_challenges(id, puzzle_id, starts_at, ends_at, reference_ms, state)
    VALUES ('${challenge}', '${puzzle}', now() - interval '1 hour', now() + interval '1 hour', 5000, 'published');`);
  const discover = async () => {
    const response = await workerRequest("/v1/challenges", "AZ", {
      authorization: `Bearer ${publisher.strong.bearer}`,
    });
    assert.equal(response.status, 200);
    return (await response.json()).items;
  };
  assert.ok((await discover()).some(({ id }) => id === challenge));
  sql("UPDATE puzivo.official_play_settings SET enabled = true;");
  const issued = await status(
    200,
    `/v1/challenges/${challenge}/start`,
    publisher.strong,
    "POST",
    "before-archive",
  );
  const resultPath = `/v1/sessions/${issued.id}/submit`;
  const replay = {
    nonce: issued.nonce,
    moves: constructiveSolution(generateBoard("2x3", issued.seed)).map(
      (move, i) => ({ ...move, elapsedMs: i + 1 }),
    ),
    replayVersion: "replay-v1",
  };
  const result = await status(
    200,
    resultPath,
    publisher.strong,
    "POST",
    "before-archive-result",
    replay,
  );
  assert.equal(result.status, "accepted");
  await attempt(200, asset, "archive", "archive", { version: 1 });
  await attempt(200, asset, "archive", "archive", { version: 1 });
  await attempt(200, asset, "publish", "publish-v2", { version: 2 });
  assert.ok(!(await discover()).some(({ id }) => id === challenge));
  assert.equal(
    (await list()).find(({ id }) => id === asset)?.sha256,
    catalogV2.hashes[0],
  );
  assert.deepEqual(await image(200, catalogV1.paths[0]), catalogV1.objects[0]);
  assert.equal(
    sql(`SELECT r.sha256 FROM puzivo.official_puzzles AS p JOIN puzivo.catalog_revisions AS r
    ON r.asset_id=p.asset_id AND r.version=p.asset_version WHERE p.id='${puzzle}';`),
    catalogV1.hashes[0],
  );

  const start = await workerRequest(
    `/v1/challenges/${challenge}/start`,
    "AZ",
    {
      authorization: `Bearer ${advertiser.strong.bearer}`,
      "idempotency-key": "archive-no-new-sessions",
    },
    "POST",
  );
  assert.equal(start.status, 404);
  assert.deepEqual(
    await status(
      200,
      resultPath,
      publisher.strong,
      "POST",
      "before-archive-result",
      replay,
    ),
    result,
  );
  sql("UPDATE puzivo.official_play_settings SET enabled = false;");
  const direct = await fetch(
    new URL("/rpc/puzivo_catalog_publication_command", restOrigin),
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${advertiser.strong.bearer}`,
      },
      body: JSON.stringify({
        operation: "archive",
        target: asset,
        revision: 2,
        starts_at: null,
        request_key: "direct",
      }),
    },
  );
  assert.equal(direct.status, 200);
  assert.equal(await direct.json(), 403);
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.catalog_publication_events WHERE asset_id='${asset}';`,
    ),
    "3",
  );
  console.log(
    "PASS curated publication, exact-revision archive, replay assets, rights, country and role boundaries",
  );
}
