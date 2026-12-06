import createClient, { type ClientOptions } from "openapi-fetch";
import type { paths } from "./generated/schema.js";

export type { components, operations, paths } from "./generated/schema.js";

export function createPuzivoClient(
  baseUrl: string,
  request?: ClientOptions["fetch"],
) {
  const url = new URL(baseUrl);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new TypeError(
      "The API requires an HTTPS base URL or a local HTTP base URL",
    );
  }
  return createClient<paths>({
    baseUrl: url.href.replace(/\/$/, ""),
    credentials: "omit",
    redirect: "error",
    ...(request ? { fetch: request } : {}),
  });
}
