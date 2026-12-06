import assert from "node:assert/strict";
import { localSupabase, withMfa } from "./local-supabase.mjs";

const routes = {
  access: "/v1/admin/access",
  catalog: "/v1/admin/catalog-revisions",
  moderation: "/v1/admin/moderation",
  summary: "/v1/admin/operations/summary",
  audit: "/v1/admin/audit",
};
const expected = {
  superadmin: Object.keys(routes),
  content_manager: ["access", "catalog"],
  ad_manager: ["access"],
  moderator: ["access", "moderation"],
  analyst: ["access", "summary"],
};

export async function checkControlCenter({
  gateway,
  restOrigin,
  authOrigin,
  database,
  guest,
  serviceToken,
}) {
  const { sql, signup, status } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  async function member(name) {
    const basic = await signup({
      email: `staff-${name}@example.test`,
      password: "disposable-staff-yes-1!",
    });
    sql(`INSERT INTO puzivo.profiles(id) VALUES ('${basic.id}');`);
    return { basic, strong: await withMfa(authOrigin, basic) };
  }
  const outsiders = await member("review");
  for (const route of Object.values(routes)) {
    await status(401, route);
    await status(403, route, guest);
    await status(403, route, outsiders.strong);
  }
  const staff = {};
  for (const role of Object.keys(expected)) {
    staff[role] = await member(role);
    const change = `SELECT puzivo.set_control_center_role('${staff[role].basic.id}', '${role}', true, 'Synthetic provisioning');`;
    assert.equal(sql(change), "t");
    assert.equal(sql(change), "f");
  }

  for (const [role, allowed] of Object.entries(expected)) {
    for (const [view, route] of Object.entries(routes)) {
      await status(403, route, staff[role].basic);
      await status(
        allowed.includes(view) ? 200 : 403,
        route,
        staff[role].strong,
      );
    }
    const { roles } = await status(200, routes.access, staff[role].strong);
    assert.deepEqual(roles, [role]);
  }

  sql(`INSERT INTO puzivo.catalog_revisions (asset_id, version, sha256, width, height, source_url, license_key, credit)
    SELECT ('cc130000-0000-4000-8000-' || lpad(value::text, 12, '0'))::uuid, 1, repeat('a',64),
      1080, 1620, 'https://example.test/synthetic', 'test-license', 'Synthetic catalog credit'
    FROM generate_series(1,30) AS data(value);`);
  const content = staff.content_manager.strong;
  const firstPage = await status(200, routes.catalog, content);
  assert.equal(firstPage.items.length, 25);
  assert.ok(firstPage.cursor);
  const secondPage = await status(
    200,
    `${routes.catalog}?cursor=${firstPage.cursor}`,
    content,
  );
  assert.ok(secondPage.items.length > 0);
  assert.ok(secondPage.items.every((item) => item.id > firstPage.cursor));
  for (const item of [...firstPage.items, ...secondPage.items]) {
    assert.deepEqual(Object.keys(item).sort(), [
      "credit",
      "id",
      "state",
      "version",
    ]);
  }
  await status(400, `${routes.catalog}?cursor=invalid`, content);
  await status(400, `${routes.catalog}?cursor=a&cursor=b`, content);
  await status(400, `${routes.access}?view=audit`, content);
  const moderation = await status(
    200,
    routes.moderation,
    staff.moderator.strong,
  );
  assert.ok(moderation.items.length > 0);
  for (const item of moderation.items) {
    assert.deepEqual(Object.keys(item).sort(), [
      "id",
      "status",
      "targetId",
      "targetType",
    ]);
  }
  assert.deepEqual(await status(200, routes.summary, staff.analyst.strong), {
    catalogRevisions: Number(
      sql("SELECT count(*) FROM puzivo.catalog_revisions;"),
    ),
    openReports: Number(
      sql(
        "SELECT count(*) FROM puzivo.moderation_reports WHERE state IN ('submitted','reviewing');",
      ),
    ),
  });

  const admin = staff.superadmin.strong;
  const before = await status(200, routes.audit, admin);
  assert.equal(before.items.length, 5);
  assert.ok(
    before.items.every(
      ({ action, reason }) =>
        action === "grant" && reason === "Synthetic provisioning",
    ),
  );
  const change = `SELECT puzivo.set_control_center_role('${content.id}', 'content_manager', false, 'Access reviewed');`;
  assert.equal(sql(change), "t");
  assert.equal(sql(change), "f");
  await status(403, routes.catalog, content);
  const after = await status(200, routes.audit, admin);
  assert.equal(after.items.length, 6);
  assert.equal(after.items[0].action, "revoke");
  assert.equal(after.items[0].reason, "Access reviewed");
  const page = await status(
    200,
    `${routes.audit}?cursor=${after.items[0].id}`,
    admin,
  );
  assert.deepEqual(page.items, before.items);

  const rpc = new URL("/rpc/puzivo_control_center_read", restOrigin);
  for (const [actor, expectedStatus] of [
    [null, 401],
    [{ bearer: serviceToken }, 403],
  ]) {
    const response = await fetch(rpc, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(actor ? { authorization: `Bearer ${actor.bearer}` } : {}),
      },
      body: JSON.stringify({ view_name: "audit", cursor_value: null }),
    });
    assert.equal(response.status, expectedStatus);
  }
  const crossRole = await fetch(rpc, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.analyst.strong.bearer}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ view_name: "audit", cursor_value: null }),
  });
  assert.equal(crossRole.status, 200);
  assert.deepEqual(await crossRole.json(), { status: 403 });

  for (const [origin, expectedCode] of [
    ["https://admin.example.test", 204],
    ["https://play.example.test", 403],
  ]) {
    const response = await fetch(new URL(routes.catalog, gateway), {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": "GET" },
    });
    assert.equal(response.status, expectedCode);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      expectedCode === 204 ? origin : null,
    );
  }
  console.log(
    "Control Center: five roles, real TOTP, cross-role HTTP and RPC denial, pagination, minimized results, revocation and audit passed.",
  );
}
