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

export async function runIdentityBootstrap(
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
  if (
    !exact(body, "installationId", "locale") ||
    typeof body.installationId !== "string" ||
    !uuid.test(body.installationId) ||
    typeof body.locale !== "string" ||
    body.locale.length > 35 ||
    !/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(body.locale)
  )
    return { status: 400 };

  const response = await requestJson(
    new URL("/rest/v1/rpc/puzivo_identity_bootstrap", player.config.base),
    player.config.key,
    player.token,
    {
      installation_id: body.installationId,
      requested_locale: body.locale,
      request_key: key,
    },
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
