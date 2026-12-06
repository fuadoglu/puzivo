import assert from "node:assert/strict";
import { localSupabase, uuid } from "./local-supabase.mjs";

const leagueRoot = "/v1/leagues";
const reports = "/v1/reports";
const bootstrap = "/v1/identity/bootstrap";

export async function checkModeration({
  gateway,
  restOrigin,
  authOrigin,
  database,
}) {
  const { signup, status, call, sql } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  const [owner, peer, outsider] = await Promise.all([
    signup({}),
    signup({}),
    signup({}),
  ]);
  await Promise.all(
    [owner, peer, outsider].map((actor, index) =>
      status(200, bootstrap, actor, "POST", "bootstrap", {
        installationId: `af050000-0000-4000-8000-00000000000${index + 1}`,
        locale: "en",
      }),
    ),
  );
  const league = await status(200, leagueRoot, owner, "POST", "create", {
    name: "Moderation fixture",
    cadence: "weekly",
    privacy: "private",
  });
  assert.match(league.id, uuid);
  const path = `${leagueRoot}/${league.id}`;
  const invite = await status(200, `${path}/invites`, owner, "POST", "invite", {
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    maxUses: 2,
  });
  await status(200, "/v1/invites/redeem", peer, "POST", "join", {
    token: invite.token,
  });
  const roster = await status(200, `${path}/members`, owner);
  const member = roster.items.find((row) => row.role === "member");
  assert.match(member.memberId, uuid);
  assert.notEqual(member.memberId, peer.id);
  const report = {
    targetType: "player",
    targetId: member.memberId,
    reason: "A synthetic moderation concern.",
  };
  const block = `/v1/players/${member.memberId}/block`;
  await status(401, reports, null, "POST", "anon", report);
  await status(404, reports, outsider, "POST", "foreign", report);
  await status(404, block, outsider, "POST", "foreign");
  await status(404, `/v1/players/${peer.id}/block`, owner, "POST", "auth-id");
  await status(400, reports, owner, "POST", "bad", { ...report, reason: " " });
  const responses = await Promise.all([
    call(reports, owner, "POST", "report", report),
    call(reports, owner, "POST", "report", report),
  ]);
  assert.deepEqual(
    responses.map((response) => response.status),
    [200, 200],
  );
  const acknowledgement = responses[0].body;
  assert.match(acknowledgement.id, uuid);
  assert.deepEqual(responses[1].body, acknowledgement);
  await status(409, reports, owner, "POST", "report", {
    ...report,
    reason: "Changed report.",
  });
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.moderation_reports WHERE reporter_id = '${owner.id}';`,
    ),
    "1",
  );
  await status(404, reports, owner, "POST", "ad-closed", {
    ...report,
    targetType: "ad",
  });

  const browserBypass = await fetch(
    new URL("/rpc/puzivo_moderation_action", restOrigin),
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${outsider.bearer}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        action_name: "report",
        args: report,
        request_key: "direct-foreign",
      }),
    },
  );
  assert.equal(browserBypass.status, 200);
  assert.deepEqual(await browserBypass.json(), { status: 404 });
  assert.equal(browserBypass.headers.get("cache-control"), "private, no-store");

  const confirmations = await Promise.all([
    status(200, block, owner, "POST", "block-a"),
    status(200, block, owner, "POST", "block-b"),
  ]);
  for (const body of confirmations)
    assert.deepEqual(body, { id: member.memberId, status: "accepted" });
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.private_sharing_blocks WHERE blocker_id = '${owner.id}' AND blocked_id = '${peer.id}';`,
    ),
    "1",
  );
  const hidden = await status(200, `${path}/members`, owner);
  assert.equal(
    hidden.items.some((row) => row.memberId === member.memberId),
    false,
  );
  await status(404, "/v1/invites/redeem", peer, "POST", "blocked-redeem", {
    token: invite.token,
  });
  assert.equal(
    sql("SELECT enabled FROM puzivo.private_sharing_settings;"),
    "f",
  );
  assert.equal(sql("SELECT enabled FROM puzivo.ad_delivery_settings;"), "f");
  console.log(
    "Local Supabase moderation passed. Shared-league scope, concurrent report and block receipts and the blocked roster were verified.",
  );
}
