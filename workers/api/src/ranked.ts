import type { components } from "@puzivo/api-client";
import {
  generateBoard,
  generatorVersion,
  gridProfiles,
  isGridId,
  maxReplayMoves,
  replayVersion,
  validateReplay,
} from "@puzivo/game-engine";
import { exact, hashToken, utc } from "./rpc.js";
import {
  authenticatePlayer,
  type Env,
  jwtClaims,
  parseBoundedJson,
  record,
  requestJson,
  sha256,
  uuid,
} from "./supabase.js";

type Schemas = components["schemas"];
type RankedReply = { status: number; body?: Schemas["Session" | "Ack"] };
type RankedRoute = { action: "start" | "submit"; id: string };

export function rankedRoute(pathname: string): RankedRoute | null {
  const start = pathname.match(/^\/v1\/challenges\/([^/]+)\/start$/)?.[1];
  if (start) return { action: "start", id: start };
  const submit = pathname.match(/^\/v1\/sessions\/([^/]+)\/submit$/)?.[1];
  return submit ? { action: "submit", id: submit } : null;
}

function transactionCredentials(env: Env) {
  const service = env.SUPABASE_RANKED_SECRET_KEY;
  const nonceKey = env.RANKED_NONCE_SECRET;
  if (!service || !nonceKey || !sha256.test(nonceKey)) return null;
  if (/^sb_secret_[\w-]+$/.test(service)) return { key: service, nonceKey };
  return jwtClaims(service)?.role === "service_role"
    ? { key: service, bearer: service, nonceKey }
    : null;
}

async function nonceFor(
  secret: string,
  actor: string,
  challenge: string,
  key: string,
) {
  const raw = Uint8Array.from(secret.match(/../g) ?? [], (pair) =>
    Number.parseInt(pair, 16),
  );
  const signer = await crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new TextEncoder().encode(
    JSON.stringify(["puzivo-ranked-v1", actor, challenge, key]),
  );
  const digest = await crypto.subtle.sign("HMAC", signer, bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function puzzleContext(value: Record<string, unknown>) {
  if (
    typeof value.grid !== "string" ||
    !isGridId(value.grid) ||
    typeof value.seed !== "number" ||
    !Number.isInteger(value.seed) ||
    value.seed < 1 ||
    value.seed > 4294967295 ||
    value.ruleset !== "ranked-v1" ||
    value.generatorVersion !== generatorVersion
  )
    return null;
  return {
    grid: value.grid,
    seed: value.seed,
    ruleset: value.ruleset,
    generatorVersion,
  };
}

function readIssuedSession(
  value: unknown,
  challenge: string,
  nonce: string,
): Schemas["Session"] | null {
  if (
    !exact(
      value,
      "id",
      "challengeId",
      "grid",
      "seed",
      "ruleset",
      "generatorVersion",
      "assetHash",
      "startedAt",
      "expiresAt",
    ) ||
    typeof value.id !== "string" ||
    !uuid.test(value.id) ||
    value.challengeId !== challenge ||
    typeof value.assetHash !== "string" ||
    !sha256.test(value.assetHash)
  )
    return null;
  const source = puzzleContext(value);
  const startedAt = utc(value.startedAt);
  const expiresAt = utc(value.expiresAt);
  if (!source || !startedAt || !expiresAt || startedAt >= expiresAt)
    return null;
  return {
    id: value.id,
    challengeId: challenge,
    nonce,
    seed: source.seed,
    ruleset: source.ruleset,
    generatorVersion: source.generatorVersion,
    assetHash: value.assetHash,
    ...gridProfiles[source.grid],
    startedAt,
    expiresAt,
  };
}

function acknowledgement(value: unknown): Schemas["Ack"] | null {
  return exact(value, "id", "status") &&
    typeof value.id === "string" &&
    uuid.test(value.id) &&
    (value.status === "accepted" || value.status === "rejected")
    ? { id: value.id, status: value.status }
    : null;
}

async function parseSubmission(request: Request) {
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return null;
  let value: unknown;
  try {
    value = await parseBoundedJson(request.body, 160 * 1024);
  } catch {
    return null;
  }
  if (
    !exact(value, "nonce", "moves", "replayVersion") ||
    typeof value.nonce !== "string" ||
    !sha256.test(value.nonce) ||
    value.replayVersion !== replayVersion ||
    !Array.isArray(value.moves) ||
    !value.moves.length ||
    value.moves.length > maxReplayMoves
  )
    return null;
  const moves: Schemas["Move"][] = [];
  for (const move of value.moves as unknown[]) {
    if (
      !exact(move, "kind", "source", "target", "elapsedMs") ||
      (move.kind !== "swap" && move.kind !== "group") ||
      typeof move.source !== "number" ||
      !Number.isInteger(move.source) ||
      move.source < 0 ||
      move.source > 95 ||
      typeof move.target !== "number" ||
      !Number.isInteger(move.target) ||
      move.target < 0 ||
      move.target > 95 ||
      typeof move.elapsedMs !== "number" ||
      !Number.isSafeInteger(move.elapsedMs) ||
      move.elapsedMs < 0
    )
      return null;
    moves.push({
      kind: move.kind,
      source: move.source,
      target: move.target,
      elapsedMs: move.elapsedMs,
    });
  }
  return { nonce: value.nonce, moves };
}

export async function runRanked(
  request: Request,
  url: URL,
  route: RankedRoute,
  env: Env,
): Promise<RankedReply> {
  const key = request.headers.get("idempotency-key");
  if (
    !uuid.test(route.id) ||
    url.searchParams.size ||
    !key ||
    !/^[A-Za-z0-9._~-]{1,128}$/.test(key)
  )
    return { status: 400 };
  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  const credentials = transactionCredentials(env);
  if (!credentials) return { status: 503 };
  const rpcUrl = new URL(
    "/rest/v1/rpc/puzivo_official_transaction",
    player.config.base,
  );
  const base = {
    actor_key: player.actor,
    resource_key: route.id,
    request_digest: await hashToken(key),
  };
  const call = async (
    operation: "start" | "inspect" | "submit",
    nonce: string,
    replay: string | null,
    elapsed: number | null,
    cost: number | null,
  ) => {
    const response = await requestJson(
      rpcUrl,
      credentials.key,
      credentials.bearer,
      {
        ...base,
        operation,
        nonce_digest: nonce,
        content_digest: replay,
        elapsed,
        move_cost: cost,
      },
    );
    if (response.status !== 200 || !record(response.data))
      return { status: 503 };
    if (
      exact(response.data, "status") &&
      typeof response.data.status === "number" &&
      [400, 403, 404, 409, 429, 503].includes(response.data.status)
    )
      return { status: response.data.status };
    return response.data.status === 200 &&
      exact(response.data, "status", "body")
      ? { status: 200, body: response.data.body }
      : { status: 503 };
  };

  if (route.action === "start") {
    if (request.body) return { status: 400 };
    const nonce = await nonceFor(
      credentials.nonceKey,
      player.actor,
      route.id,
      key,
    );
    const response = await call(
      "start",
      await hashToken(nonce),
      null,
      null,
      null,
    );
    if (response.status !== 200) return { status: response.status };
    const session = readIssuedSession(response.body, route.id, nonce);
    return session ? { status: 200, body: session } : { status: 503 };
  }

  const replay = await parseSubmission(request);
  if (!replay) return { status: 400 };
  const nonce = await hashToken(replay.nonce);
  const digest = await hashToken(JSON.stringify([replayVersion, replay.moves]));
  const context = await call("inspect", nonce, digest, null, null);
  if (context.status !== 200) return { status: context.status };
  const previous = acknowledgement(context.body);
  if (previous) return { status: 200, body: previous };
  if (
    !exact(
      context.body,
      "grid",
      "seed",
      "ruleset",
      "generatorVersion",
      "elapsedMs",
    )
  )
    return { status: 503 };
  const puzzle = puzzleContext(context.body);
  const elapsed = context.body.elapsedMs;
  if (
    !puzzle ||
    typeof elapsed !== "number" ||
    !Number.isSafeInteger(elapsed) ||
    elapsed < 1
  )
    return { status: 503 };
  const validated = validateReplay(
    generateBoard(puzzle.grid, puzzle.seed),
    replayVersion,
    replay.moves,
    {
      groupEnabled: true,
      maxElapsedMs: elapsed,
    },
  );
  const saved = await call(
    "submit",
    nonce,
    digest,
    validated.ok ? elapsed : null,
    validated.ok ? validated.transpositionCost : null,
  );
  if (saved.status !== 200) return { status: saved.status };
  const result = acknowledgement(saved.body);
  return result ? { status: 200, body: result } : { status: 503 };
}
