import assert from "node:assert/strict";
import { localSupabase, uuid } from "./local-supabase.mjs";

export async function checkAuthorizationMatrix({
  gateway,
  restOrigin,
  authOrigin,
  database,
  fixtureId,
  first,
  registered,
  manager,
}) {
  const { sql, status } = localSupabase({ gateway, authOrigin, database });
  const ownResult = {
    targetType: "result",
    targetId: fixtureId(71),
    reason: "Fixture integrity review",
  };
  const pause = `/v1/admin/campaigns/${fixtureId(82)}/pause`;
  const fingerprint = `SELECT jsonb_build_array(
    (SELECT count(*) FROM puzivo.moderation_reports),
    (SELECT count(*) FROM puzivo.private_sharing_blocks),
    (SELECT count(*) FROM puzivo.ad_campaign_audit),
    (SELECT count(*) FROM puzivo.official_score_ledger),
    (SELECT count(*) FROM puzivo.profile_update_receipts),
    (SELECT nickname FROM puzivo.profiles WHERE id = '${first.id}')
  );`;
  const before = sql(fingerprint);

  await status(401, "/v1/profile", null);
  for (const [actor, expectedAccount] of [
    [first, "guest"],
    [registered, "registered"],
    [manager, "registered"],
  ]) {
    const profile = await status(200, "/v1/profile", actor);
    assert.equal(profile.id, actor.id);
    assert.equal(profile.accountType, expectedAccount);
    assert.equal(profile.email, undefined);
    await status(400, "/v1/profile", actor, "PATCH", "profile-spoof", {
      id: fixtureId(81),
      nickname: "Impersonation fixture",
    });
  }
  await status(401, "/v1/reports", null, "POST", "public-report", ownResult);
  await status(
    404,
    "/v1/reports",
    registered,
    "POST",
    "foreign-report",
    ownResult,
  );
  await status(
    404,
    "/v1/reports",
    manager,
    "POST",
    "financial-role-report",
    ownResult,
  );
  await status(403, pause, first, "POST", "guest-pause");
  await status(403, pause, registered, "POST", "registered-pause");
  await status(404, pause, manager, "POST", "nonexistent-pause");

  for (const actor of [null, first, registered, manager]) {
    const response = await fetch(
      new URL(`/puzivo_profile_self?id=eq.${first.id}`, restOrigin),
      {
        method: "PATCH",
        headers: {
          ...(actor ? { authorization: `Bearer ${actor.bearer}` } : {}),
          "content-type": "application/json",
        },
        body: JSON.stringify({ nickname: "Direct write fixture" }),
      },
    );
    assert.ok(
      [401, 403].includes(response.status),
      "PostgREST rejects direct profile changes for every client role",
    );
    await response.body.cancel();
  }

  assert.equal(
    sql(fingerprint),
    before,
    "all unauthorized writes left stored data unchanged",
  );
  const accepted = await status(
    200,
    "/v1/reports",
    first,
    "POST",
    "owned-score-report",
    ownResult,
  );
  assert.match(accepted.id, uuid);
  assert.equal(accepted.status, "accepted");
  assert.equal(
    sql("SELECT enabled FROM puzivo.private_sharing_settings;"),
    "f",
  );
  assert.equal(sql("SELECT enabled FROM puzivo.ad_delivery_settings;"), "f");
  assert.equal(sql("SELECT enabled FROM puzivo.official_play_settings;"), "f");
  console.log(
    "Local Supabase authorization matrix passed for anonymous, guest, registered and advertiser MFA callers. Denied writes left stored data unchanged.",
  );
}
