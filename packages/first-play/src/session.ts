import { createBoard, isSolved } from "@puzivo/game-engine";
import { type FirstPlay, startFirstPlay } from "./index.js";

export type Progress = Readonly<{
  format: 1;
  revision: number;
  tiles: readonly number[];
}>;

export interface ProgressStore {
  load(): Promise<unknown>;
  write(expectedRevision: number, next: Progress): Promise<boolean>;
}

type Phase =
  | "loading"
  | "ready"
  | "saving"
  | "volatile"
  | "failed"
  | "reloaded";
type Snapshot = Readonly<{ game: FirstPlay; phase: Phase }>;

export function puzzleCompletion({ game, phase }: Snapshot) {
  if (!isSolved(game.board)) return "playing";
  return phase === "loading" || phase === "volatile" ? "unsaved" : "complete";
}

export const progressMessages: Partial<Record<Phase, string>> = {
  loading: "Loading saved puzzle…",
  volatile: "Progress cannot be saved on this device.",
  failed: "Move could not be saved. Try again.",
  reloaded: "Puzzle reloaded from saved progress.",
};

function decode(value: unknown, initial: FirstPlay) {
  if (value === null) return { revision: 0, game: initial };
  if (
    typeof value !== "object" ||
    value === null ||
    !("format" in value) ||
    value.format !== 1 ||
    !("revision" in value) ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !("tiles" in value)
  )
    throw new TypeError("Invalid starter puzzle progress");

  return {
    revision: value.revision,
    game: {
      board: createBoard(initial.board.gridId, value.tiles),
      selected: null,
    },
  };
}

export function createFirstPlaySession(open: () => Promise<ProgressStore>) {
  return createPuzzleSession(startFirstPlay(), open);
}

export function createPuzzleSession(
  initial: FirstPlay,
  open?: () => Promise<ProgressStore>,
) {
  let snapshot: Snapshot = { game: initial, phase: open ? "loading" : "ready" };
  let store: ProgressStore | null = null;
  let revision = 0;
  let loading: Promise<void> | undefined;
  const listeners = new Set<() => void>();

  function publish(game: FirstPlay, phase: Phase) {
    snapshot = { game, phase };
    for (const listener of listeners) listener();
  }

  async function load() {
    if (!open) return;
    loading ??= (async () => {
      try {
        const storage = await open();
        const restored = decode(await storage.load(), initial);
        store = storage;
        revision = restored.revision;
        publish(restored.game, "ready");
      } catch {
        publish(snapshot.game, "volatile");
      }
    })();
    return loading;
  }

  async function change(transform: (game: FirstPlay) => FirstPlay) {
    if (snapshot.phase === "loading" || snapshot.phase === "saving") return;
    const prior = snapshot.game;
    const next = transform(prior);
    if (next === prior) return;
    if (!store || prior.board === next.board) {
      publish(next, snapshot.phase);
      return;
    }

    publish(prior, "saving");
    try {
      if (
        await store.write(revision, {
          format: 1,
          revision: revision + 1,
          tiles: next.board.tiles,
        })
      ) {
        revision += 1;
        publish(next, "ready");
      } else {
        const restored = decode(await store.load(), initial);
        revision = restored.revision;
        publish(restored.game, "reloaded");
      }
    } catch {
      publish(prior, "failed");
    }
  }

  return {
    load,
    change,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
