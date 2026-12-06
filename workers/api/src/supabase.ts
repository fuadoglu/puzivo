import type { CatalogBucket } from "./catalog-publication.js";

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const sha256 = /^[a-f0-9]{64}$/;
const maxJsonBytes = 65536;

export type Env = Readonly<{
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_RANKED_SECRET_KEY?: string;
  RANKED_NONCE_SECRET?: string;
  CATALOG_CDN_URL?: string;
  CATALOG_ORIGIN?: CatalogBucket;
  WEB_ORIGIN?: string;
  ADMIN_WEB_ORIGIN?: string;
}>;

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function origin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    return !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      (url.protocol === "https:" || (url.protocol === "http:" && loopback))
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function jwtClaims(token: string): Record<string, unknown> | null {
  if (token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
    return null;
  const [, body] = token.split(".");
  if (!body) return null;
  try {
    const bytes = Uint8Array.from(
      atob(body.replaceAll("-", "+").replaceAll("_", "/")),
      (char) => char.charCodeAt(0),
    );
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return record(claims) ? claims : null;
  } catch {
    return null;
  }
}

export function supabaseConfig(env: Env) {
  const base = origin(env.SUPABASE_URL);
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return null;
  // Legacy local projects still use the signed anon key.
  if (!/^sb_publishable_[\w-]+$/.test(key) && jwtClaims(key)?.role !== "anon")
    return null;
  return { base, key };
}

export async function requestJson(
  url: URL,
  apiKey: string,
  token?: string,
  payload?: Record<string, unknown>,
) {
  const headers = new Headers({ apikey: apiKey, accept: "application/json" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (payload) headers.set("content-type", "application/json");
  const response = await fetch(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(3500),
    ...(payload ? { method: "POST", body: JSON.stringify(payload) } : {}),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return { status: response.status, data: null };
  }
  return {
    status: response.status,
    data: await parseBoundedJson(response.body, maxJsonBytes),
  };
}

export async function parseBoundedJson(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<unknown> {
  if (!body) throw new Error("Missing JSON body");
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error("JSON body exceeds limit");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function authenticatePlayer(request: Request, env: Env) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([\w.-]+)$/i)?.[1];
  if (!token) return { kind: "unauthorized" } as const;
  const claims = jwtClaims(token);
  if (
    !claims ||
    typeof claims.sub !== "string" ||
    !uuid.test(claims.sub) ||
    claims.role !== "authenticated" ||
    claims.aud !== "authenticated" ||
    typeof claims.exp !== "number" ||
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= Date.now() / 1000 ||
    typeof claims.is_anonymous !== "boolean"
  )
    return { kind: "unauthorized" } as const;

  const config = supabaseConfig(env);
  if (!config) return { kind: "unavailable" } as const;
  if (claims.iss !== `${config.base}/auth/v1`)
    return { kind: "unauthorized" } as const;

  // Auth verifies the token signature. PostgREST validates the same token
  // independently and applies row-level policies using its verified claims.
  const identity = await requestJson(
    new URL("/auth/v1/user", config.base),
    config.key,
    token,
  );
  if ([400, 401, 403, 404].includes(identity.status))
    return { kind: "unauthorized" } as const;
  if (identity.status !== 200) return { kind: "unavailable" } as const;
  if (!record(identity.data) || identity.data.id !== claims.sub)
    return { kind: "unauthorized" } as const;
  return {
    kind: "authenticated",
    config,
    token,
    actor: claims.sub,
    guest: claims.is_anonymous,
  } as const;
}
