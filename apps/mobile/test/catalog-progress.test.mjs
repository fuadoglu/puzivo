import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import {
  activeCatalogKey,
  createCatalogProgress,
} from "../catalog-progress.ts";

const first = "catalog:acadia-01:version-one";
const next = "catalog:zion-17:version-two";

function fixture(initial = null) {
  const rows = new Map();
  if (initial !== null) rows.set(activeCatalogKey, initial);
  return {
    rows,
    storage: {
      async getItem(key) {
        return rows.get(key) ?? null;
      },
      async setItem(key, value) {
        rows.set(key, value);
      },
      async removeItem(key) {
        rows.delete(key);
      },
    },
  };
}

test("a saved marker is restored on a new launch once and removal clears it", async () => {
  const { storage, rows } = fixture();
  await createCatalogProgress(storage).remember(first);
  assert.equal(rows.get(activeCatalogKey), first);

  const launch = createCatalogProgress(storage);
  const restored = [];
  launch.restoreOnce((key) => restored.push(key));
  await setImmediate();
  launch.restoreOnce((key) => restored.push(key));
  await setImmediate();
  assert.deepEqual(restored, [first]);

  await launch.remember(null);
  const cleared = createCatalogProgress(storage);
  cleared.restoreOnce((key) => restored.push(key));
  await setImmediate();
  assert.equal(cleared.getSnapshot(), false);
  assert.equal(rows.has(activeCatalogKey), false);
  assert.deepEqual(restored, [first]);
});

test("a player's route choice wins over an unfinished restore", async () => {
  const { storage } = fixture();
  const read = Promise.withResolvers();
  storage.getItem = () => read.promise;
  const launch = createCatalogProgress(storage);
  const restored = [];
  launch.restoreOnce((key) => restored.push(key));
  launch.skipRestore();
  read.resolve(first);
  await setImmediate();
  assert.deepEqual(restored, []);
});

test("a remounted starter reuses the pending read after its old effect is cleaned up", async () => {
  const { storage } = fixture();
  const read = Promise.withResolvers();
  let reads = 0;
  storage.getItem = () => {
    reads++;
    return read.promise;
  };
  const launch = createCatalogProgress(storage);
  const cancel = launch.restoreOnce(() => assert.fail("Cancelled callback"));
  cancel();
  const restored = [];
  launch.restoreOnce((key) => restored.push(key));
  read.resolve(first);
  await setImmediate();
  assert.equal(reads, 1);
  assert.deepEqual(restored, [first]);
});

test("marker failures report unavailable resume without rejecting navigation", async () => {
  const { storage, rows } = fixture(first);
  const unavailable = async () => {
    throw new Error("Storage unavailable");
  };
  const launch = createCatalogProgress({
    ...storage,
    getItem: unavailable,
    setItem: unavailable,
  });
  launch.restoreOnce(() => assert.fail("Unreadable marker was restored"));
  await setImmediate();
  assert.equal(launch.getSnapshot(), true);
  await assert.doesNotReject(launch.remember(next));
  assert.equal(rows.get(activeCatalogKey), first);
  await launch.remember(null);
  assert.equal(launch.getSnapshot(), false);
  assert.equal(rows.has(activeCatalogKey), false);

  rows.set(activeCatalogKey, first);
  const failedClear = createCatalogProgress({
    ...storage,
    removeItem: unavailable,
  });
  await assert.doesNotReject(failedClear.remember(null));
  assert.equal(failedClear.getSnapshot(), true);
  failedClear.restoreOnce(() => assert.fail("Stale marker overrode the exit"));
  await setImmediate();
  assert.equal(rows.get(activeCatalogKey), first);
});

test("overlapping marker updates persist in order and recover after a failure", async () => {
  const { storage, rows } = fixture(first);
  const unblock = Promise.withResolvers();
  const launch = createCatalogProgress({
    ...storage,
    setItem: () => unblock.promise,
  });
  const notices = [];
  const unsubscribe = launch.subscribe(() =>
    notices.push(launch.getSnapshot()),
  );
  const selection = launch.remember(next);
  const exit = launch.remember(null);
  await setImmediate();
  assert.equal(rows.get(activeCatalogKey), first);
  unblock.reject(new Error("Interrupted marker write"));
  await Promise.all([selection, exit]);
  unsubscribe();
  assert.equal(launch.getSnapshot(), false);
  assert.equal(rows.has(activeCatalogKey), false);
  assert.deepEqual(notices, [true, false]);
});

test("a read-only SQLite marker preserves the old key and allows recovery", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE storage (key TEXT PRIMARY KEY, value TEXT)");
    const read = db.prepare("SELECT value FROM storage WHERE key = ?");
    const write = db.prepare("INSERT OR REPLACE INTO storage VALUES (?, ?)");
    const remove = db.prepare("DELETE FROM storage WHERE key = ?");
    write.run(activeCatalogKey, first);
    db.exec("PRAGMA query_only = ON");

    const catalog = createCatalogProgress({
      async getItem(key) {
        return read.get(key)?.value ?? null;
      },
      async setItem(key, value) {
        write.run(key, value);
      },
      async removeItem(key) {
        remove.run(key);
      },
    });
    await catalog.remember(next);
    await catalog.remember(null);
    assert.equal(catalog.getSnapshot(), true);
    assert.equal(read.get(activeCatalogKey).value, first);

    db.exec("PRAGMA query_only = OFF");
    await catalog.remember(next);
    assert.equal(catalog.getSnapshot(), false);
    assert.equal(read.get(activeCatalogKey).value, next);
  } finally {
    db.close();
  }
});
