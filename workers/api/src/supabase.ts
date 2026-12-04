export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const sha256 = /^[a-f0-9]{64}$/;
const maxJsonBytes = 65536;

export type Env = Readonly<{
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  CATALOG_CDN_URL?: string;
  WEB_ORIGIN?: string;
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

export async function requestJson(url: URL, apiKey: string, token?: string) {
  const headers = new Headers({ apikey: apiKey, accept: "application/json" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return { status: response.status, data: null };
  }
  if (!response.body) throw new Error("Missing upstream response body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxJsonBytes)
        throw new Error("Upstream response exceeds limit");
      text += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(text + decoder.decode());
    return { status: response.status, data };
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
