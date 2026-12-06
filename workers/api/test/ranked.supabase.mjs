import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constructiveSolution, generateBoard } from "@puzivo/game-engine";
import { localSupabase, uuid } from "./local-supabase.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");

export async function checkRanked({
  gateway,
  restOrigin,
  authOrigin,
  database,
  fixtureId,
  first,
  second,
}) {
  const { sql, status } = localSupabase({ gateway, authOrigin, database });
  const challengeId = fixtureId(50);
  const start = `/v1/challenges/${challengeId}/start`;
  await status(401, start, null, "POST", "missing-auth");
  await status(503, start, first, "POST", "closed");
  sql("UPDATE puzivo.official_play_settings SET enabled = true;");

  const [session, replayedStart] = await Promise.all([
    status(200, start, first, "POST", "begin"),
    status(200, start, first, "POST", "begin"),
  ]);
  assert.deepEqual(session, replayedStart);
  assert.match(session.id, uuid);
  assert.equal(session.challengeId, challengeId);
  assert.equal(session.ruleset, "ranked-v1");
  assert.equal(session.assetHash, "a".repeat(64));
  assert.equal(
    sql(
      `SELECT nonce_hash FROM puzivo.official_sessions WHERE id = '${session.id}';`,
    ),
    digest(session.nonce),
  );
  await status(409, start, first, "POST", "fresh-start-key");
  await status(
    409,
    `/v1/challenges/${fixtureId(52)}/start`,
    first,
    "POST",
    "begin",
  );

  const bypass = await fetch(
    new URL("/rpc/puzivo_official_transaction", restOrigin),
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${first.bearer}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operation: "submit",
        actor_key: first.id,
        resource_key: session.id,
        request_digest: digest("bypass"),
        nonce_digest: digest(session.nonce),
        content_digest: digest("bypass-replay"),
        elapsed: 1,
        move_cost: 1,
      }),
    },
  );
  assert.ok([403, 404].includes(bypass.status));
  await bypass.body.cancel();

  const submit = `/v1/sessions/${session.id}/submit`;
  const moves = constructiveSolution(generateBoard("2x3", session.seed)).map(
    (move, i) => ({ ...move, elapsedMs: i + 1 }),
  );
  const replay = { nonce: session.nonce, moves, replayVersion: "replay-v1" };
  await status(404, submit, second, "POST", "cross-user", replay);
  await status(400, submit, first, "POST", "score-spoof", {
    ...replay,
    points: 1000,
  });
  await status(409, submit, first, "POST", "wrong-nonce", {
    ...replay,
    nonce: "a".repeat(64),
  });
  const [accepted, repeated] = await Promise.all([
    status(200, submit, first, "POST", "result", replay),
    status(200, submit, first, "POST", "result", replay),
  ]);
  assert.deepEqual(accepted, repeated);
  assert.equal(accepted.status, "accepted");
  assert.match(accepted.id, uuid);
  await status(409, submit, first, "POST", "result", {
    ...replay,
    moves: moves.slice(0, 1),
  });
  await status(409, submit, first, "POST", "new-submit-key", replay);
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.official_score_ledger WHERE result_id = '${accepted.id}';`,
    ),
    "1",
  );
  const result = await status(200, `/v1/sessions/${session.id}/result`, first);
  assert.equal(result.status, "accepted");
  assert.ok(result.elapsedMs > 0);
  assert.equal(
    result.points,
    Math.min(1000, Math.floor(3_000_000 / result.elapsedMs)),
  );

  const otherSession = await status(200, start, second, "POST", "other-begin");
  const rejected = await status(
    200,
    `/v1/sessions/${otherSession.id}/submit`,
    second,
    "POST",
    "tamper",
    {
      ...replay,
      nonce: otherSession.nonce,
      moves: [{ kind: "swap", source: 0, target: 0, elapsedMs: 0 }],
    },
  );
  assert.equal(rejected.status, "rejected");
  assert.match(rejected.id, uuid);
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.official_score_ledger WHERE result_id = '${rejected.id}';`,
    ),
    "0",
  );

  const expired = fixtureId(73);
  const expiredNonce = "c".repeat(64);
  sql(`INSERT INTO puzivo.official_sessions (id,player_id,challenge_id,nonce_hash,started_at,expires_at)
    VALUES ('${expired}','${first.id}','${fixtureId(48)}','${digest(expiredNonce)}',now()-interval '15 minutes',now()-interval '1 minute');`);
  await status(
    409,
    `/v1/sessions/${expired}/submit`,
    first,
    "POST",
    "expired",
    { ...replay, nonce: expiredNonce },
  );
  sql("UPDATE puzivo.official_play_settings SET enabled = false;");
  await status(503, start, first, "POST", "closed-again");
  console.log(
    "Local Supabase ranked transactions passed. Concurrent issuance and acceptance, role isolation, replay tampering and expiry were verified.",
  );
}
