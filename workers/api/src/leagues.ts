import type { components } from "@puzivo/api-client";
import { exact, hashToken, utc } from "./rpc.js";
import {
  authenticatePlayer,
  type Env,
  parseBoundedJson,
  record,
  requestJson,
  uuid,
} from "./supabase.js";

type Schemas = components["schemas"];
type League = Schemas["League"];
type Member = Schemas["Member"];
type Body = Schemas["League" | "LeaguePage" | "MemberPage" | "Ack" | "Invite"];
type Action =
  | "list"
  | "create"
  | "detail"
  | "update"
  | "roster"
  | "role"
  | "remove"
  | "leave"
  | "transfer"
  | "issue"
  | "redeem"
  | "revoke";
type Method = "GET" | "POST" | "PATCH" | "DELETE";
type Route = Readonly<{
  actions: Partial<Record<Method, Action>>;
  id?: string;
  memberId?: string;
}>;

const roles = ["owner", "admin", "member"] as const;
const pageSize = 50;
const cursorPrefix = "v1.";

export function leagueRoute(path: string): Route | null {
  if (path === "/v1/leagues")
    return { actions: { GET: "list", POST: "create" } };
  if (path === "/v1/invites/redeem") return { actions: { POST: "redeem" } };
  const inviteId = path.match(/^\/v1\/invites\/([^/]+)\/revoke$/)?.[1];
  if (inviteId) return { actions: { POST: "revoke" }, id: inviteId };
  const match = path.match(
    /^\/v1\/leagues\/([^/]+)(?:\/(members|invites|leave|transfer)(?:\/([^/]+))?)?$/,
  );
  const id = match?.[1];
  if (!id) return null;
  const [, , segment, memberId] = match;
  if (segment === "members")
    return memberId
      ? { actions: { PATCH: "role", DELETE: "remove" }, id, memberId }
      : { actions: { GET: "roster" }, id };
  if (memberId) return null;
  if (segment === "invites") return { actions: { POST: "issue" }, id };
  if (segment === "leave" || segment === "transfer")
    return { actions: { POST: segment }, id };
  return { actions: { GET: "detail", PATCH: "update" }, id };
}

function isId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

function cadence(value: unknown): value is League["cadence"] {
  return value === "weekly" || value === "monthly";
}

function leagueName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name &&
    [...name].length <= 60 &&
    !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
    ? name
    : null;
}

async function argumentsFor(
  request: Request,
  route: Route,
  action: Action,
  after: string | null,
) {
  const { id, memberId } = route;
  if (
    ["list", "detail", "roster", "leave", "remove", "revoke"].includes(action)
  ) {
    if (request.body !== null) return null;
    if (action === "list") return { after };
    if (action === "roster") return { id, after };
    if (action === "remove") return { id, memberId };
    if (action === "revoke") return { inviteId: id };
    return { id };
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(contentType))
    return null;
  let value: unknown;
  try {
    value = await parseBoundedJson(request.body, 2048);
  } catch {
    return null;
  }
  switch (action) {
    case "create": {
      if (
        !exact(value, "name", "cadence", "privacy") ||
        !cadence(value.cadence) ||
        value.privacy !== "private"
      )
        return null;
      const name = leagueName(value.name);
      return name
        ? { name, cadence: value.cadence, privacy: value.privacy }
        : null;
    }
    case "update": {
      if (
        !record(value) ||
        Object.keys(value).some((key) => key !== "name" && key !== "cadence")
      )
        return null;
      const changes: Schemas["LeaguePatch"] = {};
      if (Object.hasOwn(value, "name")) {
        const name = leagueName(value.name);
        if (!name) return null;
        changes.name = name;
      }
      if (Object.hasOwn(value, "cadence")) {
        if (!cadence(value.cadence)) return null;
        changes.cadence = value.cadence;
      }
      return { id, changes };
    }
    case "role":
      return exact(value, "role") &&
        (value.role === "admin" || value.role === "member")
        ? { id, memberId, role: value.role }
        : null;
    case "transfer":
      return exact(value, "memberId") && isId(value.memberId)
        ? { id, memberId: value.memberId }
        : null;
    case "issue": {
      if (
        !exact(value, "expiresAt", "maxUses") ||
        typeof value.maxUses !== "number" ||
        !Number.isSafeInteger(value.maxUses) ||
        value.maxUses < 1 ||
        value.maxUses > 10_000
      )
        return null;
      const expiresAt = utc(value.expiresAt);
      return expiresAt ? { id, expiresAt, maxUses: value.maxUses } : null;
    }
    case "redeem":
      return exact(value, "token") &&
        typeof value.token === "string" &&
        value.token.length >= 1 &&
        value.token.length <= 512
        ? { tokenHash: await hashToken(value.token) }
        : null;
    default:
      return null;
  }
}

function readLeague(row: unknown): League | null {
  if (
    !exact(row, "id", "name", "cadence", "role") ||
    !isId(row.id) ||
    !cadence(row.cadence)
  )
    return null;
  const name = leagueName(row.name);
  const role = roles.find((value) => value === row.role);
  return name && name === row.name && role
    ? { id: row.id, name, cadence: row.cadence, role }
    : null;
}

function readMember(row: unknown): Member | null {
  if (
    !exact(row, "memberId", "playerNumber", "nickname", "role") ||
    !isId(row.memberId) ||
    typeof row.playerNumber !== "string" ||
    !/^[1-9][0-9]{0,18}$/.test(row.playerNumber) ||
    (row.nickname !== null &&
      (typeof row.nickname !== "string" ||
        [...row.nickname].length < 1 ||
        [...row.nickname].length > 40))
  )
    return null;
  const role = roles.find((value) => value === row.role);
  return role
    ? {
        memberId: row.memberId,
        playerNumber: row.playerNumber,
        nickname: row.nickname,
        role,
      }
    : null;
}

function readPage<T>(
  data: unknown,
  after: string | null,
  parse: (row: unknown) => T | null,
  key: (row: T) => string,
) {
  if (!Array.isArray(data) || data.length > pageSize + 1) return null;
  let previous = after;
  const items: T[] = [];
  for (const row of data) {
    const item = parse(row);
    if (!item || (previous && key(item) <= previous)) return null;
    previous = key(item);
    if (items.length < pageSize) items.push(item);
  }
  const last = items.at(-1);
  return {
    items,
    cursor: last && data.length > pageSize ? cursorPrefix + key(last) : null,
  };
}

function readBody(
  action: Action,
  data: unknown,
  route: Route,
  after: string | null,
): Body | null {
  if (action === "list")
    return readPage(data, after, readLeague, (league) => league.id);
  if (action === "roster")
    return readPage(data, after, readMember, (member) => member.memberId);
  if (action === "issue") {
    if (
      !exact(data, "id", "token", "expiresAt") ||
      !isId(data.id) ||
      typeof data.token !== "string" ||
      !/^pl1_[0-9a-f]{64}$/.test(data.token)
    )
      return null;
    const expiresAt = utc(data.expiresAt);
    return expiresAt ? { id: data.id, token: data.token, expiresAt } : null;
  }
  if (
    action === "role" ||
    action === "remove" ||
    action === "leave" ||
    action === "transfer" ||
    action === "revoke"
  ) {
    const id = route.memberId ?? route.id;
    const status =
      action === "role" || action === "transfer" ? "completed" : "revoked";
    return id &&
      exact(data, "id", "status") &&
      data.id === id &&
      data.status === status
      ? { id, status }
      : null;
  }
  const league = readLeague(data);
  return league && (!route.id || route.id === league.id) ? league : null;
}

export async function runLeague(
  request: Request,
  url: URL,
  route: Route,
  env: Env,
): Promise<{ status: number; body?: Body }> {
  const action = route.actions[request.method as Method];
  const key = request.headers.get("idempotency-key");
  const callerCursor = url.searchParams.get("cursor");
  const after = callerCursor?.slice(cursorPrefix.length) ?? null;
  const paged = action === "list" || action === "roster";
  if (
    !action ||
    (route.id && !isId(route.id)) ||
    (route.memberId && !isId(route.memberId)) ||
    (request.method === "GET"
      ? key !== null
      : !key || !/^[A-Za-z0-9._~-]{1,128}$/.test(key)) ||
    (paged
      ? [...url.searchParams.keys()].some((name) => name !== "cursor") ||
        url.searchParams.getAll("cursor").length > 1 ||
        (callerCursor !== null &&
          (!callerCursor.startsWith(cursorPrefix) || !isId(after)))
      : url.searchParams.size > 0)
  )
    return { status: 400 };

  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  const args = await argumentsFor(request, route, action, after);
  if (!args) return { status: 400 };
  const response = await requestJson(
    new URL("/rest/v1/rpc/puzivo_league_action", player.config.base),
    player.config.key,
    player.token,
    { action_name: action, args, request_key: key },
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
  if (status !== 200 || !exact(response.data, "status", "body"))
    return { status: 503 };
  const safeBody = readBody(action, body, route, after);
  return safeBody ? { status, body: safeBody } : { status: 503 };
}
