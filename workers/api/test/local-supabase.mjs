import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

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
