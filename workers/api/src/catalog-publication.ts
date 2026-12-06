import { exact, utc } from "./rpc.js";
import {
  authenticatePlayer,
  type Env,
  parseBoundedJson,
  record,
  requestJson,
  supabaseConfig,
  uuid,
} from "./supabase.js";

export type CatalogBucket = Readonly<{
  get(key: string): Promise<{
    body: ReadableStream<Uint8Array>;
    size: number;
  } | null>;
}>;

const maxVersion = 2147483647;

export function publicationRoute(path: string) {
  const match = /^\/v1\/admin\/media\/([^/]+)\/(publish|archive)$/.exec(path);
  const id = match?.[1];
  const operation = match?.[2];
  return id && (operation === "publish" || operation === "archive")
    ? { id, operation }
    : null;
}

export function edgeCountry(request: Request) {
  const cf: unknown = Reflect.get(request, "cf");
  if (!record(cf)) return null;
  const country = cf.country;
  return typeof country === "string" && /^[A-Z]{2}$/.test(country)
    ? country
    : null;
}

export async function changePublication(
  request: Request,
  url: URL,
  route: NonNullable<ReturnType<typeof publicationRoute>>,
  env: Env,
) {
  const identity = await authenticatePlayer(request, env);
  if (identity.kind === "unauthorized") return 401;
  if (identity.kind === "unavailable") return 503;
  if (identity.guest) return 403;
  const key = request.headers.get("idempotency-key");
  if (
    !uuid.test(route.id) ||
    url.searchParams.size ||
    !key ||
    !/^[\w.~-]{1,128}$/.test(key) ||
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return 400;

  let body: unknown;
  try {
    body = await parseBoundedJson(request.body, 1024);
  } catch {
    return 400;
  }
  if (!record(body)) return 400;
  const scheduled =
    route.operation === "publish" && exact(body, "version", "startsAt");
  if (
    !(scheduled || exact(body, "version")) ||
    typeof body.version !== "number" ||
    !Number.isInteger(body.version) ||
    body.version < 1 ||
    body.version > maxVersion
  )
    return 400;
  const startsAt = scheduled ? utc(body.startsAt) : null;
  if (scheduled && !startsAt) return 400;

  const { status, data } = await requestJson(
    new URL(
      "/rest/v1/rpc/puzivo_catalog_publication_command",
      identity.config.base,
    ),
    identity.config.key,
    identity.token,
    {
      operation: route.operation,
      target: route.id,
      revision: body.version,
      starts_at: startsAt,
      request_key: key,
    },
  );
  if (status === 401) return 401;
  if (status !== 200) return 503;
  switch (data) {
    case 200:
    case 400:
    case 401:
    case 403:
    case 404:
    case 409:
      return data;
    default:
      return 503;
  }
}

export async function readCatalogObject(request: Request, url: URL, env: Env) {
  const match =
    /^\/catalog\/([0-9a-f-]+)\/([1-9][0-9]{0,9})\/([0-9a-f]{64})\.webp$/.exec(
      url.pathname,
    );
  const [, target, version, hash] = match ?? [];
  const revision = Number(version);
  if (
    !target ||
    !uuid.test(target) ||
    revision > maxVersion ||
    !hash ||
    url.searchParams.size
  )
    return { status: 404 as const };
  const config = supabaseConfig(env);
  if (!config || !env.CATALOG_ORIGIN) return { status: 503 as const };
  const { status, data } = await requestJson(
    new URL("/rest/v1/rpc/puzivo_catalog_object_allowed", config.base),
    config.key,
    undefined,
    { target, revision, hash, country: edgeCountry(request) },
  );
  if (status !== 200 || typeof data !== "boolean")
    return { status: 503 as const };
  if (!data) return { status: 404 as const };

  const object = await env.CATALOG_ORIGIN.get(url.pathname.slice(1));
  if (!object) return { status: 503 as const };
  return { status: 200 as const, object };
}
