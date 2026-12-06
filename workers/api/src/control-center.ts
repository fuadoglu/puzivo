import {
  authenticatePlayer,
  type Env,
  record,
  requestJson,
} from "./supabase.js";

const reads = new Map([
  ["/v1/admin/access", { view: "access", paged: false }],
  ["/v1/admin/catalog-revisions", { view: "catalog", paged: true }],
  ["/v1/admin/moderation", { view: "moderation", paged: true }],
  ["/v1/admin/operations/summary", { view: "summary", paged: false }],
  ["/v1/admin/audit", { view: "audit", paged: true }],
]);

export function controlCenterRoute(pathname: string) {
  return reads.get(pathname);
}

export async function readControlCenter(
  request: Request,
  url: URL,
  route: NonNullable<ReturnType<typeof controlCenterRoute>>,
  env: Env,
) {
  const identity = await authenticatePlayer(request, env);
  if (identity.kind === "unauthorized") return { status: 401 };
  if (identity.kind === "unavailable") return { status: 503 };
  if (identity.guest) return { status: 403 };

  const keys = Array.from(url.searchParams.keys());
  const cursor = url.searchParams.get("cursor");
  if (
    keys.length &&
    (!route.paged ||
      keys.length !== 1 ||
      cursor === null ||
      cursor.length < 1 ||
      cursor.length > 64)
  )
    return { status: 400 };

  const { status, data } = await requestJson(
    new URL("/rest/v1/rpc/puzivo_control_center_read", identity.config.base),
    identity.config.key,
    identity.token,
    { view_name: route.view, cursor_value: cursor },
  );
  if (status === 401) return { status: 401 };
  if (status !== 200 || !record(data)) return { status: 503 };
  if (data.status === 400 || data.status === 401 || data.status === 403)
    return { status: data.status };
  if (data.status !== 200 || !record(data.body)) return { status: 503 };
  return { status: 200, body: data.body };
}
