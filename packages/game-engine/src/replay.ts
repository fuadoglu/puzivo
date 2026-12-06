import { type Board, isSolved } from "./board.js";
import { applyMove, type Move } from "./moves.js";

export const replayVersion = "replay-v1";
export const maxReplayMoves = 2000;
type ReplayFailure =
  | "wrong-version"
  | "invalid-moves"
  | "invalid-timing"
  | "illegal-move"
  | "unfinished"
  | "after-completion";
type ReplayResult =
  | Readonly<{ ok: true; finishOffsetMs: number; transpositionCost: number }>
  | Readonly<{ ok: false; reason: ReplayFailure }>;

type RecordedMove = Move & Readonly<{ elapsedMs: number }>;

function isRecordedMove(value: unknown): value is RecordedMove {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const keys = Object.keys(value);
  if (
    keys.length !== 4 ||
    !["kind", "source", "target", "elapsedMs"].every((key) =>
      keys.includes(key),
    )
  )
    return false;
  const move = value as Record<string, unknown>;
  return (
    (move.kind === "swap" || move.kind === "group") &&
    Number.isInteger(move.source) &&
    Number.isInteger(move.target) &&
    Number.isSafeInteger(move.elapsedMs)
  );
}

export function validateReplay(
  initial: Board,
  version: unknown,
  moves: unknown,
  limits: Readonly<{ maxElapsedMs: number; groupEnabled: boolean }>,
): ReplayResult {
  if (version !== replayVersion) return { ok: false, reason: "wrong-version" };
  if (
    !Array.isArray(moves) ||
    moves.length === 0 ||
    moves.length > maxReplayMoves
  ) {
    return { ok: false, reason: "invalid-moves" };
  }
  if (!Number.isSafeInteger(limits.maxElapsedMs) || limits.maxElapsedMs < 0) {
    throw new RangeError("Invalid server replay time bound");
  }
  let board = initial;
  let elapsed = 0;
  let cost = 0;
  for (const move of moves) {
    if (isSolved(board)) return { ok: false, reason: "after-completion" };
    if (!isRecordedMove(move)) return { ok: false, reason: "invalid-moves" };
    if (move.elapsedMs < elapsed || move.elapsedMs > limits.maxElapsedMs) {
      return { ok: false, reason: "invalid-timing" };
    }
    if (move.kind === "group" && !limits.groupEnabled)
      return { ok: false, reason: "illegal-move" };
    const next = applyMove(board, move);
    if (next.cost === 0) return { ok: false, reason: "illegal-move" };
    board = next.board;
    cost += next.cost;
    elapsed = move.elapsedMs;
  }
  return isSolved(board)
    ? { ok: true, finishOffsetMs: elapsed, transpositionCost: cost }
    : { ok: false, reason: "unfinished" };
}
