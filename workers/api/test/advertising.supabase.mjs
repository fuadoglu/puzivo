import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { localSupabase, uuid } from "./local-supabase.mjs";

const campaigns = "/v1/admin/campaigns";
const fixtures = {
  primary: "aff00000-0000-4000-8000-000000000001",
  secondary: "aff00000-0000-4000-8000-000000000002",
  transition: "aff00000-0000-4000-8000-000000000003",
  media: "aff00000-0000-4000-8000-000000000004",
};

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let digits = 0;
  const key = [];
  for (const char of secret.replace(/=+$/, "").toUpperCase()) {
    const next = alphabet.indexOf(char);
    assert.ok(next >= 0, "TOTP secret has valid base32 encoding");
    bits = (bits << 5) | next;
    digits += 5;
    if (digits >= 8) {
      digits -= 8;
      key.push(bits >> digits);
      bits &= (1 << digits) - 1;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hmac = createHmac("sha1", Buffer.from(key)).update(counter).digest();
  const code = (hmac.readUInt32BE(hmac.at(-1) & 15) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

async function withMfa(authOrigin, user) {
  async function authPost(path, body) {
    const response = await fetch(new URL(path, authOrigin), {
      method: "POST",
      headers: {
        authorization: `Bearer ${user.bearer}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(
      response.status,
      200,
      `Local Auth ${path} (${data.error_code ?? "ok"})`,
    );
    return data;
  }
  const factor = await authPost("/factors", {
    factor_type: "totp",
    friendly_name: "Disposable local fixture",
  });
  assert.match(factor.id, uuid);
  const challenge = await authPost(`/factors/${factor.id}/challenge`, {});
  assert.match(challenge.id, uuid);
  const verified = await authPost(`/factors/${factor.id}/verify`, {
    challenge_id: challenge.id,
    code: totp(factor.totp.secret),
  });
  const bearer = verified.access_token;
  assert.equal(typeof bearer, "string");
  const claims = JSON.parse(
    Buffer.from(bearer.split(".")[1], "base64url").toString("utf8"),
  );
  assert.equal(claims.aal, "aal2");
  return { id: user.id, bearer };
}

export async function checkAdvertising({
  gateway,
  restOrigin,
  authOrigin,
  database,
  player,
}) {
  const { sql, signup, call, status } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  const user = await signup({
    email: "ads-manager@example.test",
    password: "fixture-for-ads-manager-1!",
  });
  const otherUser = await signup({
    email: "other-ads-manager@example.test",
    password: "fixture-for-ads-manager-2!",
  });
  sql(`
    INSERT INTO puzivo.profiles(id) VALUES ('${user.id}'), ('${otherUser.id}');
    INSERT INTO puzivo.ad_advertisers VALUES ('${fixtures.primary}', 'Advertiser A'), ('${fixtures.secondary}', 'Advertiser B');
    INSERT INTO puzivo.ad_manager_grants VALUES ('${user.id}', '${fixtures.primary}'), ('${otherUser.id}', '${fixtures.secondary}');
  `);
  const draft = {
    advertiserId: fixtures.primary,
    name: "Şəkil sponsorluğu",
    billing: { model: "cpc", priceMinor: "1234", currency: "KWD" },
    includeCountries: ["AZ", "US"],
    excludeCountries: ["FR"],
    startsAt: "2026-12-04T09:00:00.000Z",
    endsAt: "2026-12-10T09:00:00.000Z",
    totalBudgetMinor: "9223372036854775",
    dailyBudgetMinor: "5000",
    placements: ["sponsored_collection", "next_level"],
    priority: 1,
    frequencyCap: 2,
    impressionCommitment: null,
  };
  await status(401, campaigns, null);
  await status(403, campaigns, player);
  await status(403, campaigns, user, "POST", "without-mfa", draft);
  const direct = await fetch(
    new URL("/rpc/puzivo_ad_campaign_action", restOrigin),
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${user.bearer}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        action_name: "list",
        args: { after: null },
        request_key: null,
      }),
    },
  );
  assert.equal(direct.status, 200);
  assert.deepEqual(await direct.json(), { status: 403 });
  const privateTable = await fetch(new URL("/ad_campaigns", restOrigin), {
    headers: {
      authorization: `Bearer ${user.bearer}`,
      "accept-profile": "puzivo",
    },
  });
  assert.equal(privateTable.status, 406);
  await privateTable.body.cancel();

  const manager = await withMfa(authOrigin, user);
  const otherManager = await withMfa(authOrigin, otherUser);
  await status(404, campaigns, manager, "POST", "wrong-scope", {
    ...draft,
    advertiserId: fixtures.secondary,
  });
  await status(400, campaigns, manager, "POST", "overflow", {
    ...draft,
    totalBudgetMinor: "9223372036854776",
  });
  await status(400, campaigns, manager, "POST", "unsupported-country", {
    ...draft,
    includeCountries: ["ZZ"],
  });
  const responses = await Promise.all([
    call(campaigns, manager, "POST", "create", draft),
    call(campaigns, manager, "POST", "create", draft),
  ]);
  assert.deepEqual(
    responses.map(({ status }) => status),
    [200, 200],
  );
  const created = responses[0].body;
  assert.deepEqual(responses[1].body, created);
  assert.match(created.id, uuid);
  assert.equal(created.status, "draft");
  const path = `${campaigns}/${created.id}`;
  await status(409, campaigns, manager, "POST", "create", {
    ...draft,
    priority: 10,
  });
  assert.deepEqual(await status(200, campaigns, otherManager), {
    items: [],
    cursor: null,
  });
  await status(404, path, otherManager, "PATCH", "cross-tenant", {
    expectedVersion: 1,
    name: "Denied",
  });
  const edits = await Promise.all([
    call(path, manager, "PATCH", "edit-1", {
      expectedVersion: 1,
      name: "Finance draft A",
    }),
    call(path, manager, "PATCH", "edit-2", {
      expectedVersion: 1,
      name: "Finance draft B",
    }),
  ]);
  assert.deepEqual(edits.map(({ status }) => status).sort(), [200, 409]);
  const { items } = await status(200, campaigns, manager);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    id: created.id,
    name: edits[0].status === 200 ? "Finance draft A" : "Finance draft B",
    currency: "KWD",
    status: "draft",
    version: 2,
    budgetMinor: draft.totalBudgetMinor,
    spentMilliMinor: "0",
  });
  assert.equal(
    sql(`SELECT total_milli_minor || ':' || daily_milli_minor || ':' || currency_minor_unit
    FROM puzivo.ad_campaigns WHERE id = '${created.id}';`),
    "9223372036854775000:5000000:3",
  );
  const creativePath = `${path}/creatives`;
  const creative = {
    mediaVariantId: fixtures.media,
    locale: "en",
    destinationUrl: "https://sponsor.example.test/play",
  };
  sql(`INSERT INTO puzivo.ad_approved_media(id, advertiser_id, object_key, sha256, license_ref)
      VALUES ('${fixtures.media}', '${fixtures.primary}', 'ad-creative/${fixtures.media}/' || repeat('b',64) || '.webp', repeat('b',64), 'fixture');
    INSERT INTO puzivo.ad_destination_hosts(advertiser_id, host) VALUES ('${fixtures.primary}', 'sponsor.example.test');`);
  await status(403, creativePath, user, "POST", "aal1-creative", creative);
  await status(
    404,
    creativePath,
    otherManager,
    "POST",
    "foreign-creative",
    creative,
  );
  await status(400, creativePath, manager, "POST", "spoof-host", {
    ...creative,
    destinationUrl: "https://sponsor.example.test@other.example.test",
  });
  await status(400, creativePath, manager, "POST", "uncleared-host", {
    ...creative,
    destinationUrl: "https://uncleared.example.test",
  });
  const duplicate = await Promise.all([
    status(201, creativePath, manager, "POST", "draft-creative", creative),
    status(201, creativePath, manager, "POST", "draft-creative", creative),
  ]);
  assert.match(duplicate[0].id, uuid);
  assert.deepEqual(duplicate[0], { id: duplicate[1].id, revision: 1 });
  await status(409, creativePath, manager, "POST", "draft-creative", {
    ...creative,
    destinationUrl: null,
  });
  sql(
    `INSERT INTO puzivo.ad_manager_grants VALUES ('${otherUser.id}', '${fixtures.primary}');`,
  );
  const revisions = await Promise.all([
    status(201, creativePath, manager, "POST", "second-revision", creative),
    status(201, creativePath, otherManager, "POST", "third-revision", creative),
  ]);
  assert.deepEqual(revisions.map(({ revision }) => revision).sort(), [2, 3]);
  sql(
    `DELETE FROM puzivo.ad_manager_grants WHERE player_id = '${otherUser.id}' AND advertiser_id = '${fixtures.primary}';`,
  );
  await status(
    404,
    creativePath,
    otherManager,
    "POST",
    "third-revision",
    creative,
  );
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.ad_creative_audit JOIN puzivo.ad_creative_revisions ON id = creative_id WHERE campaign_id = '${created.id}';`,
    ),
    "3",
  );
  await status(409, `${path}/pause`, manager, "POST", "draft-pause");
  sql(
    `UPDATE puzivo.ad_campaigns SET state = 'active' WHERE id = '${created.id}';`,
  );
  await status(409, creativePath, manager, "POST", "active-creative", creative);
  await status(
    204,
    "/v1/ads/decision",
    player,
    "POST",
    "campaign-active-gate-closed",
    {
      opportunityId: fixtures.transition,
      locale: "az",
    },
  );
  await status(404, `${path}/pause`, otherManager, "POST", "foreign-pause");
  await Promise.all([
    status(200, `${path}/pause`, manager, "POST", "pause"),
    status(200, `${path}/pause`, manager, "POST", "pause-again"),
  ]);
  assert.equal(
    sql(
      `SELECT state || ':' || version FROM puzivo.ad_campaigns WHERE id = '${created.id}';`,
    ),
    "paused:3",
  );
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.ad_campaign_audit WHERE campaign_id = '${created.id}';`,
    ),
    "3",
  );
  await status(404, `${path}/activate`, manager, "POST", "activate");

  sql(`INSERT INTO puzivo.ad_campaigns
    (advertiser_id, name, starts_at, ends_at, geo_version, currency, currency_minor_unit, billing_model,
     price_minor, total_milli_minor, daily_milli_minor, placements, priority, frequency_cap)
    SELECT advertiser_id, 'Pagination fixture', starts_at, ends_at, geo_version, currency, currency_minor_unit,
      billing_model, price_minor, total_milli_minor, daily_milli_minor, placements, priority, frequency_cap
    FROM puzivo.ad_campaigns CROSS JOIN generate_series(1,50) WHERE id = '${created.id}';`);
  const firstPage = await status(200, campaigns, manager);
  assert.equal(firstPage.items.length, 50);
  assert.match(firstPage.cursor, /^v1\./);
  const finalPage = await status(
    200,
    `${campaigns}?cursor=${firstPage.cursor}`,
    manager,
  );
  assert.equal(finalPage.items.length, 1);
  assert.equal(finalPage.cursor, null);
  assert.equal(
    new Set([...firstPage.items, ...finalPage.items].map(({ id }) => id)).size,
    51,
  );

  const opportunity = {
    completionId: fixtures.transition,
    placement: "next_level",
  };
  const decide = { opportunityId: fixtures.transition, locale: "az" };
  await status(
    401,
    "/v1/ads/opportunities",
    null,
    "POST",
    "no-session",
    opportunity,
  );
  assert.equal(
    await status(
      204,
      "/v1/ads/opportunities",
      player,
      "POST",
      "no-opportunity",
      opportunity,
    ),
    null,
  );
  assert.equal(
    await status(
      204,
      "/v1/ads/decision",
      player,
      "POST",
      "no-decision",
      decide,
    ),
    null,
  );
  sql("UPDATE puzivo.ad_delivery_settings SET enabled = true;");
  await status(
    503,
    "/v1/ads/opportunities",
    player,
    "POST",
    "always-safe",
    opportunity,
  );
  await status(503, "/v1/ads/decision", player, "POST", "always-safe", decide);
  sql("UPDATE puzivo.ad_delivery_settings SET enabled = false;");
  assert.equal(
    sql("SELECT enabled FROM puzivo.private_sharing_settings;"),
    "f",
  );
  console.log(
    "Local Supabase advertising passed with verified TOTP sessions. Advertiser scope, exact budgets, concurrent edits and creative revisions, audit, pause and disabled no-fill behavior were verified.",
  );
  return { manager, registered: user };
}
