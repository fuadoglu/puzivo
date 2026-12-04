import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const asset = "cccc0000-0000-4000-8000-000000000001";
const missing = "cccc0000-0000-4000-8000-000000000002";
const prefix = "/v1/private-puzzles";

export async function checkPrivateSharing({
  gateway,
  restOrigin,
  authOrigin,
  database,
  owner,
  player,
}) {
  function sql(input) {
    const query = spawnSync(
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
      { input, encoding: "utf8" },
    );
    assert.equal(query.status, 0, query.stderr);
    return query.stdout.trim();
  }

  async function signup(credentials) {
    const response = await fetch(new URL("/signup", authOrigin), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(credentials),
    });
    assert.equal(response.status, 200);
    const { access_token: bearer, user } = await response.json();
    assert.match(user.id, uuid);
    assert.equal(typeof bearer, "string");
    assert.equal(user.is_anonymous, !credentials.email);
    return { bearer, id: user.id };
  }

  async function call(path, actor, method = "GET", key, body) {
    const headers = new Headers();
    if (actor) headers.set("authorization", `Bearer ${actor.bearer}`);
    if (key) headers.set("idempotency-key", key);
    if (body) headers.set("content-type", "application/json");
    const response = await fetch(new URL(path, gateway), {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return { status: response.status, body: await response.json() };
  }

  async function status(expected, path, actor, method, key, body) {
    const result = await call(path, actor, method, key, body);
    assert.equal(result.status, expected, `${method ?? "GET"} ${path}`);
    return result.body;
  }

  const registered = await signup({
    email: "registered@example.test",
    password: "local-only-fixture-password-27!",
  });
  const ineligible = await signup({});
  sql(`
    INSERT INTO puzivo.profiles (id) VALUES ('${registered.id}'), ('${ineligible.id}');
    INSERT INTO puzivo.private_sharing_eligibility VALUES
      ('${owner.id}', now() + interval '1 day'),
      ('${player.id}', now() + interval '1 day'),
      ('${registered.id}', now() + interval '1 day');
    INSERT INTO puzivo.private_uploads (id, owner_id, asset_version, upload_consented_at, expires_at)
    VALUES ('${asset}', '${owner.id}', 2, now() - interval '1 minute', now() + interval '1 day');
  `);
  const create = {
    assetId: asset,
    grid: "3x4",
    leagueId: null,
    shareConsent: true,
  };
  const redeem = `${prefix}/invites/redeem`;

  await status(401, prefix, null, "POST", "anon", create);
  await status(503, prefix, owner, "POST", "create", create);
  function rpc(actor, method = "POST") {
    return fetch(new URL("/rpc/puzivo_private_sharing", restOrigin), {
      method,
      headers: {
        "content-type": "application/json",
        ...(actor ? { authorization: `Bearer ${actor.bearer}` } : {}),
      },
      ...(method === "POST"
        ? {
            body: JSON.stringify({
              action_name: "create",
              args: create,
              request_key: "create",
            }),
          }
        : {}),
    });
  }
  const anonymousRpc = await rpc(null);
  assert.ok([401, 403].includes(anonymousRpc.status));
  await anonymousRpc.body.cancel();
  const disabledRpc = await rpc(owner);
  assert.equal(disabledRpc.status, 200);
  assert.deepEqual(await disabledRpc.json(), { status: 503 });
  assert.equal(disabledRpc.headers.get("cache-control"), "private, no-store");
  const internal = await fetch(new URL("/private_uploads", restOrigin), {
    headers: {
      authorization: `Bearer ${owner.bearer}`,
      "accept-profile": "puzivo",
    },
  });
  assert.equal(internal.status, 406);
  await internal.body.cancel();

  sql("UPDATE puzivo.private_sharing_settings SET enabled = true;");
  const crossOwnerRpc = await rpc(player);
  assert.equal(crossOwnerRpc.status, 200);
  assert.deepEqual(await crossOwnerRpc.json(), { status: 404 });
  await status(403, prefix, ineligible, "POST", "age-policy-missing", create);
  await status(404, prefix, player, "POST", "cross-owner", create);
  await status(503, prefix, owner, "POST", "league-blocked", {
    ...create,
    leagueId: missing,
  });
  const created = await status(202, prefix, owner, "POST", "create", create);
  assert.match(created.id, uuid);
  assert.equal(created.status, "pending");
  const path = `${prefix}/${created.id}`;
  const invites = `${path}/invites`;
  const issueBody = {
    maxUses: 1,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
  assert.deepEqual(
    await status(202, prefix, owner, "POST", "create", create),
    created,
  );
  await status(409, prefix, owner, "POST", "create", {
    ...create,
    grid: "2x3",
  });
  assert.deepEqual(await status(200, `${path}/status`, owner), created);
  const invisibleStatus = await status(404, `${path}/status`, player);
  const absentStatus = await status(404, `${prefix}/${missing}/status`, player);
  assert.equal(invisibleStatus.code, absentStatus.code);
  assert.equal(invisibleStatus.message, absentStatus.message);
  await status(404, path, owner);
  await status(404, invites, owner, "POST", "early", issueBody);

  sql(`UPDATE puzivo.private_uploads SET state = 'approved',
    sanitized_at = clock_timestamp(), moderated_at = clock_timestamp() WHERE id = '${asset}';`);
  const frozen = await status(200, path, owner);
  assert.deepEqual(Object.keys(frozen).sort(), [
    "assetVersion",
    "expiresAt",
    "generatorVersion",
    "grid",
    "id",
    "leagueId",
    "mediaId",
    "rulesetVersion",
    "seed",
  ]);
  assert.equal(frozen.mediaId, asset);
  assert.equal(frozen.assetVersion, 2);
  await status(404, path, player);
  await status(404, `/v1/media/${asset}/access`, owner);
  const issued = await Promise.all([
    call(invites, owner, "POST", "issue", issueBody),
    call(invites, owner, "POST", "issue", issueBody),
  ]);
  assert.deepEqual(issued.map(({ status }) => status).sort(), [201, 409]);
  const invitation = issued.find(({ status }) => status === 201).body;
  assert.match(invitation.id, uuid);
  assert.match(invitation.token, /^[a-f0-9]{64}$/);
  const expectedDigest = createHash("sha256")
    .update(invitation.token)
    .digest("hex");
  assert.equal(
    sql(
      `SELECT encode(token_hash, 'hex') FROM puzivo.private_puzzle_invites WHERE id = '${invitation.id}';`,
    ),
    expectedDigest,
  );
  const redeemBody = { token: invitation.token };
  await status(403, redeem, ineligible, "POST", "ineligible", redeemBody);
  const cap = await Promise.all(
    [player, registered].map((actor) =>
      call(redeem, actor, "POST", "race", redeemBody),
    ),
  );
  assert.deepEqual(cap.map(({ status }) => status).sort(), [200, 404]);
  const winnerIndex = cap.findIndex(({ status }) => status === 200);
  const winner = [player, registered][winnerIndex];
  const loser = [registered, player][winnerIndex];
  const grant = cap[winnerIndex].body;
  assert.match(grant.grantId, uuid);
  assert.equal(grant.puzzleId, created.id);
  assert.deepEqual(
    await status(200, redeem, winner, "POST", "retry-new-key", redeemBody),
    grant,
  );
  assert.deepEqual(await status(200, path, winner), frozen);
  await status(404, path, loser);
  assert.equal(
    sql(
      `SELECT uses FROM puzivo.private_puzzle_invites WHERE id = '${invitation.id}';`,
    ),
    "1",
  );

  sql(
    `INSERT INTO puzivo.private_sharing_blocks VALUES ('${owner.id}', '${winner.id}');`,
  );
  await status(404, path, winner);
  await status(404, redeem, winner, "POST", "race", redeemBody);
  sql(
    `DELETE FROM puzivo.private_sharing_blocks WHERE blocker_id = '${owner.id}';`,
  );
  sql(
    `UPDATE puzivo.private_sharing_eligibility SET eligible_until = now() - interval '1 hour' WHERE player_id = '${winner.id}';`,
  );
  await status(403, path, winner);
  sql(
    `UPDATE puzivo.private_sharing_eligibility SET eligible_until = now() + interval '1 day' WHERE player_id = '${winner.id}';`,
  );

  await status(
    404,
    `${invites}/${invitation.id}`,
    winner,
    "DELETE",
    "cross-revoke",
  );
  await status(
    200,
    `${invites}/${invitation.id}`,
    owner,
    "DELETE",
    "revoke-invite",
  );
  await status(404, redeem, winner, "POST", "race", redeemBody);
  assert.deepEqual(await status(200, path, winner), frozen);
  await status(
    200,
    `${path}/grants/${grant.grantId}`,
    owner,
    "DELETE",
    "revoke-grant",
  );
  await status(404, path, winner);
  const next = await status(
    201,
    invites,
    owner,
    "POST",
    "second-invite",
    issueBody,
  );
  await status(404, redeem, winner, "POST", "no-revival", {
    token: next.token,
  });
  const other = await status(200, redeem, loser, "POST", "fresh-grant", {
    token: next.token,
  });
  assert.equal(other.puzzleId, created.id);
  await status(200, path, loser);
  assert.match(next.id, uuid);
  sql(
    `UPDATE puzivo.private_puzzle_invites SET expires_at = now() - interval '1 second' WHERE id = '${next.id}';`,
  );
  await status(404, redeem, loser, "POST", "fresh-grant", {
    token: next.token,
  });
  await status(200, path, loser);
  sql(
    `UPDATE puzivo.profiles SET access_state = 'deleting' WHERE id = '${owner.id}';`,
  );
  await status(404, path, loser);
  sql(
    `UPDATE puzivo.profiles SET access_state = 'active' WHERE id = '${owner.id}';`,
  );

  sql("UPDATE puzivo.private_sharing_settings SET enabled = false;");
  await status(503, path, loser);
  await status(404, path, loser, "DELETE", "cross-delete");
  await status(200, path, owner, "DELETE", "delete");
  assert.equal((await status(200, `${path}/status`, owner)).status, "revoked");
  sql("UPDATE puzivo.private_sharing_settings SET enabled = true;");
  await status(404, path, loser);
  await status(404, redeem, loser, "POST", "fresh-grant", {
    token: next.token,
  });
  await status(200, path, owner, "DELETE", "delete");
  sql("UPDATE puzivo.private_sharing_settings SET enabled = false;");
  console.log(
    "Local Supabase private sharing passed with signed guest and registered accounts. The disabled gate, owner scope, moderation, blocking, last-use race, retry, and revocation were verified.",
  );
}
