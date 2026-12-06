import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { localSupabase, uuid } from "./local-supabase.mjs";

const root = "/v1/leagues";
const redeem = "/v1/invites/redeem";
const unknown = "dda00000-0000-4000-8000-000000000001";

async function withLockedLeague(database, id, check) {
  assert.match(id, uuid);
  const transaction = spawn("docker", [
    "exec",
    "-i",
    database,
    "psql",
    "-XqAt",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
  ]);
  const output = createInterface({ input: transaction.stdout });
  const closed = once(transaction, "close");
  try {
    transaction.stdin.write(
      `BEGIN;\nSELECT id FROM puzivo.leagues WHERE id = '${id}' FOR UPDATE \\gset\n\\echo locked\n`,
    );
    const [message] = await Promise.race([once(output, "line"), closed]);
    assert.equal(message, "locked");
    await check();
  } finally {
    if (!transaction.stdin.destroyed) transaction.stdin.end("ROLLBACK;\n");
    output.close();
    assert.deepEqual(await closed, [0, null]);
  }
}

export async function checkLeagues({
  gateway,
  restOrigin,
  authOrigin,
  database,
  owner,
  player,
}) {
  const { sql, signup, call, status } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  const registered = await signup({
    email: "league-registered@example.test",
    password: "local-fixture-league-password!",
  });
  const outsider = await signup({});
  sql(
    `INSERT INTO puzivo.profiles(id) VALUES ('${registered.id}'), ('${outsider.id}');`,
  );
  assert.equal(
    sql("SELECT enabled FROM puzivo.private_sharing_settings;"),
    "f",
  );

  const createBody = {
    name: "Şəkil qrupu",
    privacy: "private",
    cadence: "weekly",
  };
  await status(401, root, null);
  await status(400, root, owner, "POST", "public", {
    ...createBody,
    privacy: "public",
  });
  const league = await status(200, root, owner, "POST", "create", createBody);
  assert.match(league.id, uuid);
  assert.deepEqual(league, {
    id: league.id,
    name: createBody.name,
    cadence: "weekly",
    role: "owner",
  });
  const path = `${root}/${league.id}`;
  const invites = `${path}/invites`;
  const roster = `${path}/members`;
  assert.deepEqual(
    await status(200, root, owner, "POST", "create", createBody),
    league,
  );
  await status(409, root, owner, "POST", "create", {
    ...createBody,
    cadence: "monthly",
  });
  assert.deepEqual(await status(200, root, player), {
    items: [],
    cursor: null,
  });
  await status(404, path, player);
  await withLockedLeague(database, league.id, () =>
    status(404, roster, player),
  );
  await status(409, `${path}/leave`, owner, "POST", "owner-leave");

  const direct = await fetch(new URL("/rpc/puzivo_league_action", restOrigin), {
    method: "POST",
    headers: {
      authorization: `Bearer ${player.bearer}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      action_name: "roster",
      args: { id: league.id, after: null },
      request_key: null,
    }),
  });
  assert.equal(direct.status, 200);
  assert.equal(direct.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await direct.json(), { status: 404 });
  const internal = await fetch(new URL("/league_members", restOrigin), {
    headers: {
      authorization: `Bearer ${owner.bearer}`,
      "accept-profile": "puzivo",
    },
  });
  assert.equal(internal.status, 406);
  await internal.body.cancel();

  const configured = await status(200, path, owner, "PATCH", "settings", {
    cadence: "monthly",
  });
  assert.equal(configured.cadence, "monthly");
  const ownerRow = (await status(200, roster, owner)).items[0];
  assert.match(ownerRow.memberId, uuid);
  assert.notEqual(ownerRow.memberId, owner.id);
  assert.equal(ownerRow.role, "owner");
  assert.deepEqual(Object.keys(ownerRow).sort(), [
    "memberId",
    "nickname",
    "playerNumber",
    "role",
  ]);

  const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
  const issue = (actor, key, maxUses = 1) =>
    status(200, invites, actor, "POST", key, { expiresAt, maxUses });
  const expired = await issue(owner, "expires");
  assert.match(expired.id, uuid);
  sql(
    `UPDATE puzivo.league_invites SET expires_at = now() - interval '1 second' WHERE id = '${expired.id}';`,
  );
  await status(404, redeem, player, "POST", "expired", {
    token: expired.token,
  });
  const invitation = await issue(owner, "first");
  assert.match(invitation.id, uuid);
  assert.match(invitation.token, /^pl1_[0-9a-f]{64}$/);
  assert.equal(
    sql(
      `SELECT encode(token_hash, 'hex') FROM puzivo.league_invites WHERE id = '${invitation.id}';`,
    ),
    createHash("sha256").update(invitation.token).digest("hex"),
  );
  await status(409, invites, owner, "POST", "first", { expiresAt, maxUses: 1 });
  const candidates = [player, registered];
  const results = await Promise.all(
    candidates.map((actor) =>
      call(redeem, actor, "POST", "race", { token: invitation.token }),
    ),
  );
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 404]);
  const winnerIndex = results.findIndex(({ status }) => status === 200);
  const winner = candidates[winnerIndex];
  const loser = candidates[1 - winnerIndex];
  const joined = results[winnerIndex].body;
  assert.deepEqual(joined, { ...configured, role: "member" });
  assert.deepEqual(
    await status(200, redeem, winner, "POST", "race", {
      token: invitation.token,
    }),
    joined,
  );
  assert.equal(
    sql(
      `SELECT uses FROM puzivo.league_invites WHERE id = '${invitation.id}';`,
    ),
    "1",
  );
  await status(403, invites, winner, "POST", "member-issue", {
    expiresAt,
    maxUses: 1,
  });
  await status(403, path, winner, "PATCH", "member-update", {
    name: "Forbidden",
  });
  await status(
    403,
    `/v1/invites/${invitation.id}/revoke`,
    winner,
    "POST",
    "member-revoke",
  );
  await status(
    200,
    `/v1/invites/${invitation.id}/revoke`,
    owner,
    "POST",
    "revoke",
  );
  await status(404, redeem, winner, "POST", "race", {
    token: invitation.token,
  });
  assert.deepEqual(await status(200, path, winner), joined);

  const second = await issue(owner, "second", 3);
  await status(200, redeem, loser, "POST", "join", { token: second.token });
  const rows = (await status(200, roster, owner)).items;
  const winnerNumber = (await status(200, "/v1/profile", winner)).playerNumber;
  const loserNumber = (await status(200, "/v1/profile", loser)).playerNumber;
  const winnerMember = rows.find((row) => row.playerNumber === winnerNumber);
  const loserMember = rows.find((row) => row.playerNumber === loserNumber);
  assert.ok(winnerMember && loserMember);
  const winnerPath = `${roster}/${winnerMember.memberId}`;
  const loserPath = `${roster}/${loserMember.memberId}`;
  const otherLeague = await status(
    200,
    root,
    outsider,
    "POST",
    "other",
    createBody,
  );
  await status(
    404,
    `${root}/${otherLeague.id}/members/${winnerMember.memberId}`,
    outsider,
    "PATCH",
    "cross-league",
    { role: "admin" },
  );
  await status(404, `${roster}/${unknown}`, owner, "DELETE", "missing-member");
  await status(200, `${path}/leave`, loser, "POST", "leave");
  await status(404, path, loser);
  await status(200, `${path}/leave`, loser, "POST", "leave");
  await status(404, redeem, loser, "POST", "join", { token: second.token });
  await status(404, redeem, loser, "POST", "old-token-new-key", {
    token: second.token,
  });

  await status(200, winnerPath, owner, "PATCH", "promote", { role: "admin" });
  await status(
    403,
    `${roster}/${ownerRow.memberId}`,
    winner,
    "DELETE",
    "remove-owner",
  );
  await status(403, `${path}/transfer`, winner, "POST", "steal", {
    memberId: winnerMember.memberId,
  });
  const adminInvite = await issue(winner, "admin-issue", 2);
  sql(
    `INSERT INTO puzivo.private_sharing_blocks VALUES ('${winner.id}', '${loser.id}');`,
  );
  await status(404, redeem, loser, "POST", "blocked", {
    token: adminInvite.token,
  });
  sql(
    `DELETE FROM puzivo.private_sharing_blocks WHERE blocker_id = '${winner.id}' AND blocked_id = '${loser.id}';`,
  );
  await status(200, redeem, loser, "POST", "new-admission", {
    token: adminInvite.token,
  });
  await status(200, `${path}/leave`, loser, "POST", "leave");
  await status(200, path, loser);
  sql(
    `INSERT INTO puzivo.private_sharing_blocks VALUES ('${loser.id}', '${winner.id}');`,
  );
  assert.equal(
    (await status(200, roster, loser)).items.some(
      (row) => row.memberId === winnerMember.memberId,
    ),
    false,
  );
  sql(
    `DELETE FROM puzivo.private_sharing_blocks WHERE blocker_id = '${loser.id}' AND blocked_id = '${winner.id}';`,
  );

  await status(200, loserPath, winner, "DELETE", "remove");
  await status(404, path, loser);
  const outstanding = await issue(winner, "before-demotion", 2);
  await status(200, winnerPath, owner, "PATCH", "demote", { role: "member" });
  assert.match(outstanding.id, uuid);
  assert.equal(
    sql(
      `SELECT (revoked_at IS NOT NULL) FROM puzivo.league_invites WHERE id = '${outstanding.id}';`,
    ),
    "t",
  );
  const newInvite = await issue(owner, "new-invite", 2);
  await status(404, redeem, loser, "POST", "no-rejoin", {
    token: newInvite.token,
  });

  await status(200, `${path}/transfer`, owner, "POST", "transfer", {
    memberId: winnerMember.memberId,
  });
  await status(200, `${path}/transfer`, owner, "POST", "transfer", {
    memberId: winnerMember.memberId,
  });
  assert.equal((await status(200, path, winner)).role, "owner");
  assert.equal((await status(200, path, owner)).role, "admin");
  await status(403, path, owner, "PATCH", "former-owner", {
    cadence: "weekly",
  });
  assert.equal(
    sql(`SELECT owner_id FROM puzivo.leagues WHERE id = '${league.id}';`),
    winner.id,
  );

  // Synthetic rows exceed both page limits without adding HTTP writes or real users.
  sql(`
    BEGIN;
    INSERT INTO puzivo.leagues (id, owner_id, name, cadence)
    SELECT ('deea0000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid, '${owner.id}', 'Page fixture', 'weekly'
    FROM generate_series(1,51) AS n;
    INSERT INTO puzivo.league_members(league_id, player_id, role)
    SELECT id, owner_id, 'owner' FROM puzivo.leagues WHERE name = 'Page fixture';
    INSERT INTO auth.users(id)
    SELECT ('deeb0000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid FROM generate_series(1,51) AS n;
    INSERT INTO puzivo.profiles(id) SELECT id FROM auth.users WHERE id::text LIKE 'deeb0000-%';
    INSERT INTO puzivo.league_members(league_id, player_id)
    SELECT '${league.id}', id FROM puzivo.profiles WHERE id::text LIKE 'deeb0000-%';
    COMMIT;
  `);
  for (const [url, field, count] of [
    [root, "id", 52],
    [roster, "memberId", 53],
  ]) {
    const first = await status(200, url, owner);
    assert.equal(first.items.length, 50);
    assert.ok(first.cursor);
    const continuation = await status(
      200,
      `${url}?cursor=${encodeURIComponent(first.cursor)}`,
      owner,
    );
    assert.equal(continuation.items.length, count - 50);
    assert.equal(continuation.cursor, null);
    assert.equal(
      new Set([...first.items, ...continuation.items].map((row) => row[field]))
        .size,
      count,
    );
  }
  assert.deepEqual(
    (await status(200, root, outsider)).items.map(({ id }) => id),
    [otherLeague.id],
  );
  sql(`UPDATE puzivo.league_write_limits SET attempts = 60, window_start = clock_timestamp() + interval '1 minute'
    WHERE actor_id = '${outsider.id}';`);
  const limited = await call(root, outsider, "POST", "throttled", createBody);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "60");
  assert.equal(
    sql("SELECT enabled FROM puzivo.private_sharing_settings;"),
    "f",
  );
  console.log(
    "Local Supabase private leagues passed with signed guest and registered accounts. Roster isolation, role changes, transfer, leave, removal, throttling, both cursor pages and concurrent last-use redemption were verified.",
  );
}
