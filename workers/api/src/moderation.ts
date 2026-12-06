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

type Ack = components["schemas"]["Ack"];
type Route = { action: "report" } | { action: "block"; targetId: string };
const targetTypes = ["player", "league", "media", "result", "ad"];

export function moderationRoute(path: string): Route | null {
  if (path === "/v1/reports") return { action: "report" };
  const targetId = path.match(/^\/v1\/players\/([^/]+)\/block$/)?.[1];
  return targetId ? { action: "block", targetId } : null;
}

async function argumentsFor(request: Request, route: Route) {
  if (route.action === "block")
    return request.body === null && uuid.test(route.targetId)
      ? { targetId: route.targetId }
      : null;
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return null;
  let value: unknown;
  try {
    value = await parseBoundedJson(request.body, 4096);
  } catch {
    return null;
  }
  if (
    !exact(value, "targetType", "targetId", "reason") ||
    typeof value.targetType !== "string" ||
    !targetTypes.includes(value.targetType) ||
    typeof value.targetId !== "string" ||
    !uuid.test(value.targetId) ||
    typeof value.reason !== "string" ||
    /\p{Cc}/u.test(value.reason.replace(/[\t\r\n]/g, ""))
  )
    return null;
  const reason = value.reason.trim();
  return reason && [...reason].length <= 500
    ? { targetType: value.targetType, targetId: value.targetId, reason }
    : null;
}

export async function runModeration(
  request: Request,
  url: URL,
  route: Route,
  env: Env,
): Promise<{ status: number; body?: Ack }> {
  const key = request.headers.get("idempotency-key");
  if (url.searchParams.size || !key || !/^[A-Za-z0-9._~-]{1,128}$/.test(key))
    return { status: 400 };
  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  const args = await argumentsFor(request, route);
  if (!args) return { status: 400 };
  const response = await requestJson(
    new URL("/rest/v1/rpc/puzivo_moderation_action", player.config.base),
    player.config.key,
    player.token,
    { action_name: route.action, args, request_key: key },
  );
  if (response.status === 401 || response.status === 429)
    return { status: response.status };
  if (response.status !== 200 || !record(response.data)) return { status: 503 };
  const { status, body } = response.data;
  if (
    exact(response.data, "status") &&
    typeof status === "number" &&
    [400, 401, 403, 404, 409, 429].includes(status)
  )
    return { status };
  if (
    status !== 200 ||
    !exact(response.data, "status", "body") ||
    !exact(body, "id", "status") ||
    typeof body.id !== "string" ||
    !uuid.test(body.id) ||
    body.status !== "accepted" ||
    (route.action === "block" && route.targetId !== body.id)
  )
    return { status: 503 };
  return { status, body: { id: body.id, status: "accepted" } };
}
