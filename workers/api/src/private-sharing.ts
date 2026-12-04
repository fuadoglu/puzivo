import type { components } from "@puzivo/api-client";
import {
  authenticatePlayer,
  type Env,
  parseBoundedJson,
  record,
  requestJson,
  sha256,
  uuid,
} from "./supabase.js";

type Schemas = components["schemas"];
export type PrivateBody = Schemas[
  | "Ack"
  | "Invite"
  | "PrivatePuzzlePlay"
  | "PrivatePuzzleState"
  | "ShareGrant"];
type Action =
  | "create"
  | "status"
  | "play"
  | "delete"
  | "issue"
  | "redeem"
  | "revoke_invite"
  | "revoke_grant";
type Method = "GET" | "POST" | "DELETE";
type Route = Readonly<{
  actions: Partial<Record<Method, Action>>;
  id?: string;
  targetId?: string;
}>;

const grids = ["2x3", "3x4", "4x6", "5x7", "6x9", "8x12"] as const;
const states = ["pending", "ready", "rejected", "revoked", "expired"] as const;
const prefix = "/v1/private-puzzles";
const maxBodyBytes = 2048;

export function privateSharingRoute(path: string): Route | null {
  if (path === prefix) return { actions: { POST: "create" } };
  if (path === `${prefix}/invites/redeem`)
    return { actions: { POST: "redeem" } };
  const child = path.match(
    /^\/v1\/private-puzzles\/([^/]+)(?:\/(status|invites|grants)(?:\/([^/]+))?)?$/,
  );
  const id = child?.[1];
  if (!id) return null;
  const [, , segment, targetId] = child;
  if (segment === "status" && !targetId)
    return { actions: { GET: "status" }, id };
  if (segment === "invites")
    return targetId
      ? { actions: { DELETE: "revoke_invite" }, id, targetId }
      : { actions: { POST: "issue" }, id };
  if (segment === "grants" && targetId)
    return { actions: { DELETE: "revoke_grant" }, id, targetId };
  return segment ? null : { actions: { GET: "play", DELETE: "delete" }, id };
}

function id(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

function gridOf(value: unknown) {
  return grids.find((grid) => grid === value);
}

function inRange(value: unknown, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= max
  );
}

function utc(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/,
  );
  if (!date) return null;
  const [, year, month, day] = date;
  const calendar = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (
    !Number.isFinite(calendar.valueOf()) ||
    calendar.getUTCDate() !== Number(day)
  )
    return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function exact(
  value: unknown,
  ...keys: string[]
): value is Record<string, unknown> {
  return (
    record(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

async function privateArguments(
  request: Request,
  route: Route,
  action: Action,
) {
  if (action !== "create" && action !== "issue" && action !== "redeem") {
    if (request.body !== null) return null;
    return route.targetId
      ? { id: route.id, targetId: route.targetId }
      : { id: route.id };
  }
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return null;
  let value: unknown;
  try {
    value = await parseBoundedJson(request.body, maxBodyBytes);
  } catch {
    return null;
  }
  if (action === "create") {
    if (
      !exact(value, "assetId", "grid", "leagueId", "shareConsent") ||
      !id(value.assetId) ||
      (value.leagueId !== null && !id(value.leagueId)) ||
      !gridOf(value.grid) ||
      value.shareConsent !== true
    )
      return null;
    return value;
  }
  if (action === "issue") {
    if (
      !exact(value, "expiresAt", "maxUses") ||
      !inRange(value.maxUses, 10_000)
    )
      return null;
    const expiresAt = utc(value.expiresAt);
    return expiresAt
      ? { id: route.id, expiresAt, maxUses: value.maxUses }
      : null;
  }
  if (
    !exact(value, "token") ||
    typeof value.token !== "string" ||
    value.token.length < 1 ||
    value.token.length > 512
  )
    return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value.token),
  );
  const tokenHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return { tokenHash };
}

function privateBody(
  action: Action,
  value: unknown,
  route: Route,
): PrivateBody | null {
  if (
    action === "delete" ||
    action === "revoke_invite" ||
    action === "revoke_grant"
  ) {
    const target = route.targetId ?? route.id;
    return target &&
      exact(value, "id", "status") &&
      value.id === target &&
      value.status === "revoked"
      ? { id: target, status: "revoked" }
      : null;
  }
  if (!record(value)) return null;
  const expiresAt = utc(value.expiresAt);
  if (!expiresAt) return null;
  if (action === "redeem") {
    return exact(value, "puzzleId", "grantId", "expiresAt") &&
      id(value.puzzleId) &&
      id(value.grantId)
      ? { puzzleId: value.puzzleId, grantId: value.grantId, expiresAt }
      : null;
  }
  if (!id(value.id)) return null;
  if (action === "issue") {
    return exact(value, "id", "token", "expiresAt") &&
      typeof value.token === "string" &&
      sha256.test(value.token)
      ? { id: value.id, token: value.token, expiresAt }
      : null;
  }
  if (route.id && value.id !== route.id) return null;
  if (action === "create" || action === "status") {
    const status = states.find((state) => state === value.status);
    return exact(value, "id", "status", "expiresAt") && status
      ? { id: value.id, status, expiresAt }
      : null;
  }
  const grid = gridOf(value.grid);
  const { mediaId, assetVersion, seed, generatorVersion, rulesetVersion } =
    value;
  if (
    !exact(
      value,
      "id",
      "leagueId",
      "mediaId",
      "assetVersion",
      "grid",
      "seed",
      "generatorVersion",
      "rulesetVersion",
      "expiresAt",
    ) ||
    !grid ||
    value.leagueId !== null ||
    !id(mediaId) ||
    !inRange(assetVersion, 2_147_483_647) ||
    !inRange(seed, 4_294_967_295) ||
    typeof generatorVersion !== "string" ||
    !/^[a-z0-9-]{1,48}$/.test(generatorVersion) ||
    typeof rulesetVersion !== "string" ||
    !/^[a-z0-9-]{1,48}$/.test(rulesetVersion)
  )
    return null;
  return {
    id: value.id,
    leagueId: null,
    mediaId,
    assetVersion,
    grid,
    seed,
    generatorVersion,
    rulesetVersion,
    expiresAt,
  };
}

export async function runPrivateSharing(
  request: Request,
  url: URL,
  route: Route,
  env: Env,
): Promise<{ status: number; body?: PrivateBody }> {
  const action = route.actions[request.method as Method];
  const key = request.headers.get("idempotency-key");
  const read = request.method === "GET";
  if (
    !action ||
    url.searchParams.size ||
    (route.id && !id(route.id)) ||
    (route.targetId && !id(route.targetId)) ||
    (read ? key !== null : !key || !/^[A-Za-z0-9._~-]{1,128}$/.test(key))
  )
    return { status: 400 };

  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  const args = await privateArguments(request, route, action);
  if (!args) return { status: 400 };

  const response = await requestJson(
    new URL("/rest/v1/rpc/puzivo_private_sharing", player.config.base),
    player.config.key,
    player.token,
    { action_name: action, args, request_key: key },
  );
  if (response.status === 401) return { status: 401 };
  if (response.status === 429) return { status: 429 };
  if (response.status !== 200 || !record(response.data)) return { status: 503 };
  const { status, body } = response.data;
  if (
    exact(response.data, "status") &&
    typeof status === "number" &&
    [400, 401, 403, 404, 409, 429, 503].includes(status)
  )
    return { status };
  const success = action === "create" ? 202 : action === "issue" ? 201 : 200;
  if (status !== success || !exact(response.data, "status", "body"))
    return { status: 503 };
  const safeBody = privateBody(action, body, route);
  return safeBody ? { status: success, body: safeBody } : { status: 503 };
}
