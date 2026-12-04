import assert from "node:assert/strict";
import { localSupabase, uuid } from "./local-supabase.mjs";

const path = "/v1/identity/bootstrap";
const firstInstallation = "ad540000-0000-4000-8000-000000000001";
const secondInstallation = "ad540000-0000-4000-8000-000000000002";
const neutralInstallation = "ad540000-0000-4000-8000-000000000003";

export async function checkIdentity({
  gateway,
  restOrigin,
  authOrigin,
  database,
}) {
  const { sql, signup, call, status } = localSupabase({
    gateway,
    authOrigin,
    database,
  });
  const guest = await signup({});
  const visitor = await signup({});
  const registered = await signup({
    email: "bootstrap-fixture@example.test",
    password: "local-fixture-bootstrap-14!",
  });
  const args = { installationId: firstInstallation, locale: "en-GB" };
  await status(401, path, null, "POST", "unauthorized", args);
  await status(404, "/v1/profile", guest);
  await status(400, path, guest, "POST", "actor-spoof", {
    ...args,
    actorId: visitor.id,
  });
  const attempts = await Promise.all([
    call(path, guest, "POST", "initial-a", args),
    call(path, guest, "POST", "initial-b", args),
  ]);
  assert.deepEqual(
    attempts.map(({ status }) => status),
    [200, 200],
  );
  const profile = attempts[0].body;
  assert.deepEqual(attempts[1].body, profile);
  assert.equal(profile.id, guest.id);
  assert.equal(profile.accountType, "guest");
  assert.equal(profile.locale, "en");
  assert.equal(profile.rankingCountry, null);
  assert.match(profile.playerNumber, /^[1-9][0-9]{0,18}$/);
  assert.deepEqual(await status(200, "/v1/profile", guest), profile);
  await status(409, path, guest, "POST", "initial-a", {
    ...args,
    installationId: secondInstallation,
  });

  const direct = await fetch(
    new URL("/rpc/puzivo_identity_bootstrap", restOrigin),
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${visitor.bearer}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        installation_id: firstInstallation,
        requested_locale: "en",
        request_key: "cross-player",
      }),
    },
  );
  assert.equal(direct.status, 200);
  assert.deepEqual(await direct.json(), { status: 409 });
  await status(404, "/v1/profile", visitor);
  const transfer = { installationId: neutralInstallation, locale: "az" };
  const collisions = await Promise.all(
    [visitor, registered].map((actor) =>
      call(path, actor, "POST", "claim", transfer),
    ),
  );
  assert.deepEqual(collisions.map((entry) => entry.status).sort(), [200, 409]);
  const assigned = await status(200, path, registered, "POST", "register", {
    installationId: secondInstallation,
    locale: "az",
  });
  assert.match(assigned.id, uuid);
  assert.equal(assigned.accountType, "registered");
  assert.equal(assigned.locale, "en");
  assert.notEqual(assigned.playerNumber, profile.playerNumber);

  sql(
    `UPDATE puzivo.profiles SET access_state = 'deleting' WHERE id = '${guest.id}';`,
  );
  await status(404, path, guest, "POST", "initial-a", args);
  await status(404, "/v1/profile", guest);
  assert.equal(
    sql(
      `SELECT count(*) FROM puzivo.installations WHERE id = '${firstInstallation}';`,
    ),
    "1",
  );
  console.log(
    "Local Supabase identity bootstrap passed. Concurrent retries, installation ownership, profile scope and deletion state were verified.",
  );
}
