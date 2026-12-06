import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  isSolved,
  selectTile,
  startFirstPlay,
  swapTiles,
} from "../dist/index.js";
import {
  createFirstPlaySession,
  createPuzzleSession,
  puzzleCompletion,
} from "../dist/session.js";
import {
  initializeCatalogProgress,
  initializeStarterProgress,
  readCatalogProgress,
  readStarterProgress,
  writeCatalogProgress,
  writeStarterProgress,
} from "../dist/sqlite.js";

const firstMove = (game) => swapTiles(game, 1, 2);
const nextMove = (game) => swapTiles(game, 2, 4);
const finalMove = (game) => swapTiles(game, 3, 4);

function durableStore(db) {
  const read = db.prepare(readStarterProgress);
  const write = db.prepare(writeStarterProgress);
  return {
    async load() {
      const row = read.get();
      return row ? JSON.parse(row.snapshot) : null;
    },
    async write(expected, next) {
      return (
        write.run({
          expected,
          next: next.revision,
          snapshot: JSON.stringify(next),
        }).changes === 1
      );
    },
  };
}

test("adding catalog storage preserves the starter and isolates each immutable round", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(initializeStarterProgress);
    const starter = createFirstPlaySession(async () => durableStore(db));
    await starter.load();
    await starter.change(firstMove);
    const before = db.prepare(readStarterProgress).get();
    db.exec(initializeCatalogProgress);
    const read = db.prepare(readCatalogProgress);
    const write = db.prepare(writeCatalogProgress);
    const first = "catalog:first:version-one";
    const next = "catalog:first:version-two";
    const snapshot = JSON.stringify({
      format: 1,
      revision: 1,
      tiles: [0, 1, 3, 4, 2, 5],
    });
    assert.equal(
      write.run({ puzzle: first, expected: 0, next: 1, snapshot }).changes,
      1,
    );
    assert.equal(
      write.run({ puzzle: first, expected: 0, next: 1, snapshot }).changes,
      0,
    );
    assert.equal(
      write.run({ puzzle: next, expected: 1, next: 2, snapshot }).changes,
      0,
    );
    assert.equal(read.get({ puzzle: first }).snapshot, snapshot);
    assert.equal(read.get({ puzzle: next }), undefined);
    assert.deepEqual(db.prepare(readStarterProgress).get(), before);
  } finally {
    db.close();
  }
});

test("an unsuccessful write preserves selection and never reports an accepted swap", async () => {
  const store = {
    load: async () => null,
    write: async () => {
      throw new Error("Temporary disk error");
    },
  };
  const session = createFirstPlaySession(async () => store);
  await session.load();
  await session.change((game) => selectTile(game, 1));
  const selected = session.getSnapshot().game;
  await session.change((game) => selectTile(game, 2));
  assert.deepEqual(session.getSnapshot(), { phase: "failed", game: selected });
});

test("a storage failure allows an unsaved solve while a session-only round can complete", async () => {
  const unavailable = createFirstPlaySession(async () => {
    throw new Error("Cannot open progress storage");
  });
  const sessionOnly = createPuzzleSession(startFirstPlay());
  for (const session of [unavailable, sessionOnly]) {
    await session.load();
    await session.change(firstMove);
    await session.change(nextMove);
    await session.change(finalMove);
    assert.equal(isSolved(session.getSnapshot().game.board), true);
  }

  assert.equal(unavailable.getSnapshot().phase, "volatile");
  assert.equal(puzzleCompletion(unavailable.getSnapshot()), "unsaved");
  assert.equal(puzzleCompletion(sessionOnly.getSnapshot()), "complete");
});

test("the final swap appears solved only after a durable commit", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(initializeStarterProgress);
    const store = durableStore(db);
    let commit = Promise.withResolvers();
    const session = createFirstPlaySession(async () => ({
      load: store.load,
      async write(expected, next) {
        if (next.revision === 3) await commit.promise;
        return store.write(expected, next);
      },
    }));
    await session.load();
    await session.change(firstMove);
    await session.change(nextMove);

    const rejected = session.change(finalMove);
    assert.equal(session.getSnapshot().phase, "saving");
    assert.equal(isSolved(session.getSnapshot().game.board), false);
    assert.equal(puzzleCompletion(session.getSnapshot()), "playing");
    assert.equal((await store.load()).revision, 2);
    commit.reject(new Error("The final write was interrupted"));
    await rejected;
    assert.equal(session.getSnapshot().phase, "failed");
    assert.equal(isSolved(session.getSnapshot().game.board), false);
    assert.equal(puzzleCompletion(session.getSnapshot()), "playing");
    assert.equal((await store.load()).revision, 2);

    commit = Promise.withResolvers();
    const retried = session.change(finalMove);
    assert.equal(isSolved(session.getSnapshot().game.board), false);
    commit.resolve();
    await retried;
    assert.equal(session.getSnapshot().phase, "ready");
    assert.equal(isSolved(session.getSnapshot().game.board), true);
    assert.equal(puzzleCompletion(session.getSnapshot()), "complete");
    assert.equal((await store.load()).revision, 3);

    const reopened = createFirstPlaySession(async () => store);
    await reopened.load();
    assert.equal(puzzleCompletion(reopened.getSnapshot()), "complete");
  } finally {
    db.close();
  }
});

test("a restarted SQLite connection reads only committed moves after SIGKILL", async () => {
  const directory = await mkdtemp(join(tmpdir(), "puzivo-offline-test-"));
  const path = join(directory, "starter.db");
  const writer = new DatabaseSync(path);
  let child;
  try {
    writer.exec(initializeStarterProgress);
    const store = durableStore(writer);
    const original = createFirstPlaySession(async () => store);
    const secondTab = createFirstPlaySession(async () => store);
    await Promise.all([original.load(), secondTab.load()]);
    await original.change(firstMove);
    const committed = original.getSnapshot().game.board.tiles;
    assert.deepEqual(committed, [0, 1, 3, 4, 2, 5]);
    await secondTab.change((game) => swapTiles(game, 0, 5));
    assert.deepEqual(secondTab.getSnapshot().game.board.tiles, committed);
    assert.equal(secondTab.getSnapshot().phase, "reloaded");

    const script = `
      import { DatabaseSync } from "node:sqlite";
      const db = new DatabaseSync(process.argv[1]);
      db.exec("PRAGMA synchronous=FULL; BEGIN IMMEDIATE;");
      const write = db.prepare(${JSON.stringify(writeStarterProgress)});
      if (write.run({ expected: 1, next: 2, snapshot: '{"format":1,"revision":2,"tiles":[0,1,2,4,3,5]}' }).changes !== 1)
        throw new Error("Uncommitted write did not run");
      console.log("before-commit");
      setInterval(() => {}, 1000);
    `;
    child = spawn(
      process.execPath,
      ["--input-type=module", "-e", script, path],
      {
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Child did not reach the commit boundary")),
        5000,
      );
      child.once("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.once("exit", () => {
        clearTimeout(timeout);
        reject(new Error("Writer exited early"));
      });
      child.stdout.once("data", (message) => {
        clearTimeout(timeout);
        if (message.toString().trim() === "before-commit") resolve();
        else reject(new Error("Unexpected child response"));
      });
    });
    const exit = new Promise((resolve) =>
      child.once("exit", (_code, signal) => resolve(signal)),
    );
    child.kill("SIGKILL");
    assert.equal(await exit, "SIGKILL");

    const resumedDb = new DatabaseSync(path);
    try {
      const resumed = createFirstPlaySession(async () =>
        durableStore(resumedDb),
      );
      await resumed.load();
      assert.deepEqual(resumed.getSnapshot().game.board.tiles, committed);
      await resumed.change(nextMove);
      assert.deepEqual(
        resumed.getSnapshot().game.board.tiles,
        [0, 1, 2, 4, 3, 5],
      );
      assert.equal(resumedDb.prepare(readStarterProgress).get().revision, 2);
    } finally {
      resumedDb.close();
    }
  } finally {
    if (child && !child.signalCode && child.exitCode === null)
      child.kill("SIGKILL");
    writer.close();
    await rm(directory, { recursive: true, force: true });
  }
});
