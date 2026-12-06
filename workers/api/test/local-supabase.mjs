import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";

export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function localSupabase({ gateway, authOrigin, database }) {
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
    return {
      status: response.status,
      headers: response.headers,
      body: response.status === 204 ? null : await response.json(),
    };
  }

  async function status(expected, path, actor, method, key, body) {
    const result = await call(path, actor, method, key, body);
    assert.equal(result.status, expected, `${method ?? "GET"} ${path}`);
    return result.body;
  }

  return { sql, signup, call, status };
}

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

export async function withMfa(authOrigin, user) {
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
