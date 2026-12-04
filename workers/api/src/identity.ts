import type { components } from "@puzivo/api-client";
import { exact } from "./rpc.js";
import {
  authenticatePlayer,
  type Env,
  parseBoundedJson,
  record,
  requestJson,
  uuid,
} from "./supabase.js";

type Profile = components["schemas"]["Profile"];

export function readProfile(
  data: unknown,
  actor: string,
  guest: boolean,
): Profile | null {
  if (!Array.isArray(data) || data.length !== 1) return null;
  const row: unknown = data[0];
  const accountType = guest ? "guest" : "registered";
  if (
    !record(row) ||
    row.id !== actor ||
    typeof row.playerNumber !== "string" ||
    !/^[1-9][0-9]{0,18}$/.test(row.playerNumber) ||
    !(
      row.nickname === null ||
      (typeof row.nickname === "string" &&
        [...row.nickname].length >= 1 &&
        [...row.nickname].length <= 40)
    ) ||
    typeof row.locale !== "string" ||
    [...row.locale].length < 1 ||
    [...row.locale].length > 35 ||
    !(
      row.rankingCountry === null ||
      (typeof row.rankingCountry === "string" &&
        /^[A-Z]{2}$/.test(row.rankingCountry))
    ) ||
    row.accountType !== accountType
  )
    return null;
  return {
    id: actor,
    playerNumber: row.playerNumber,
    nickname: row.nickname,
    locale: row.locale,
    rankingCountry: row.rankingCountry,
    accountType,
  };
}

function localeTag(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 35 &&
    /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value)
  );
}

function profilePatch(value: unknown): boolean {
  if (!record(value)) return false;
  const keys = Object.keys(value);
  if (
    !keys.length ||
    keys.some((key) => key !== "nickname" && key !== "locale")
  )
    return false;
  if (Object.hasOwn(value, "nickname") && value.nickname !== null) {
    const nickname = value.nickname;
    if (
      typeof nickname !== "string" ||
      !nickname.length ||
      [...nickname].length > 40 ||
      nickname.trim() !== nickname ||
      /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(nickname)
    )
      return false;
  }
  return !Object.hasOwn(value, "locale") || localeTag(value.locale);
}

export async function runIdentity(
  request: Request,
  url: URL,
  env: Env,
): Promise<{ status: number; body?: Profile }> {
  const key = request.headers.get("idempotency-key");
  if (
    url.searchParams.size ||
    !key ||
    !/^[A-Za-z0-9._~-]{1,128}$/.test(key) ||
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return { status: 400 };
  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  let body: unknown;
  try {
    body = await parseBoundedJson(request.body, 1024);
  } catch {
    return { status: 400 };
  }
  let rpc: string;
  let args: Record<string, unknown>;
  if (request.method === "PATCH") {
    if (!profilePatch(body)) return { status: 400 };
    rpc = "puzivo_update_profile";
    args = { patch: body, request_key: key };
  } else {
    if (
      !exact(body, "installationId", "locale") ||
      typeof body.installationId !== "string" ||
      !uuid.test(body.installationId) ||
      !localeTag(body.locale)
    )
      return { status: 400 };
    rpc = "puzivo_identity_bootstrap";
    args = {
      installation_id: body.installationId,
      requested_locale: body.locale,
      request_key: key,
    };
  }

  const response = await requestJson(
    new URL(`/rest/v1/rpc/${rpc}`, player.config.base),
    player.config.key,
    player.token,
    args,
  );
  if (response.status === 401 || response.status === 429)
    return { status: response.status };
  if (response.status !== 200 || !record(response.data)) return { status: 503 };
  const { status } = response.data;
  if (
    exact(response.data, "status") &&
    typeof status === "number" &&
    [400, 401, 403, 404, 409, 429].includes(status)
  )
    return { status };
  if (status !== 200 || !exact(response.data, "status", "body"))
    return { status: 503 };
  const profile = readProfile([response.data.body], player.actor, player.guest);
  return profile ? { status, body: profile } : { status: 503 };
}
