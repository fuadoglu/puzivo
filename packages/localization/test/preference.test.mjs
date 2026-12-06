import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  createLocalePreference,
  localeFallbackForRegion,
  resolveLocale,
} from "../dist/index.js";

test("a manual locale survives fresh instances and reset returns to device choice", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "puzivo-locale-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "locale");
  const storage = {
    async read() {
      try {
        return await readFile(file, "utf8");
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    },
    async write(value) {
      if (value === null) await rm(file, { force: true });
      else await writeFile(file, value, "utf8");
    },
  };
  const available = ["en", "az", "tr"];
  const create = () => createLocalePreference(storage, available);
  const calculate = (store) =>
    resolveLocale(
      {
        manualLocale: store.getSnapshot().value,
        deviceLocales: ["tr-TR", "en-US"],
        countryFallbackLocale: localeFallbackForRegion("AZ"),
      },
      available,
    );

  const first = create();
  await first.reload();
  assert.equal(calculate(first), "tr");
  assert.equal(await first.choose("az"), true);
  assert.equal(await readFile(file, "utf8"), "az");

  const reopened = create();
  await reopened.reload();
  assert.equal(calculate(reopened), "az");
  assert.equal(await reopened.choose(null), true);
  const reset = create();
  await reset.reload();
  assert.equal(calculate(reset), "tr");
});

test("only released exact tags can override device or regional language selection", async () => {
  const storage = {
    read: async () => "tr",
    write: async () => {
      assert.fail("Unreleased locale reached local storage");
    },
  };
  const store = createLocalePreference(storage, ["en", "az"]);
  await store.reload();
  assert.equal(store.getSnapshot().value, null);
  assert.equal(await store.choose("tr"), false);
  assert.equal(localeFallbackForRegion("az"), "az");
  assert.equal(localeFallbackForRegion("HK"), "zh-Hant");
  assert.equal(localeFallbackForRegion("ZZ"), null);
  assert.equal(
    resolveLocale(
      {
        manualLocale: store.getSnapshot().value,
        deviceLocales: ["zz-ZZ"],
        countryFallbackLocale: localeFallbackForRegion("AZ"),
      },
      ["en", "az"],
    ),
    "az",
  );
  assert.equal(
    resolveLocale(
      {
        deviceLocales: ["en-GB"],
        countryFallbackLocale: localeFallbackForRegion("AZ"),
      },
      ["en", "az"],
    ),
    "en",
  );
});

test("stale loads, competing writes and a failed commit preserve the durable choice", async () => {
  const delayedRead = Promise.withResolvers();
  const delayedWrite = Promise.withResolvers();
  let readCount = 0;
  let writeCount = 0;
  const store = createLocalePreference(
    {
      async read() {
        return ++readCount === 1 ? "az" : delayedRead.promise;
      },
      async write() {
        if (++writeCount === 1) await delayedWrite.promise;
        else throw new Error("Quota exceeded");
      },
    },
    ["en", "az", "tr"],
  );

  await store.reload();
  const stale = store.reload();
  const writing = store.choose("tr");
  assert.equal(store.getSnapshot().value, "az");
  assert.equal(await store.choose(null), false);
  delayedWrite.resolve();
  assert.equal(await writing, true);
  delayedRead.resolve("az");
  await stale;
  assert.equal(store.getSnapshot().value, "tr");
  assert.equal(await store.choose(null), false);
  assert.deepEqual(store.getSnapshot(), {
    value: "tr",
    ready: true,
    saving: false,
    failed: true,
  });
});

test("an unavailable local store falls back to automatic language", async () => {
  const store = createLocalePreference(
    {
      async read() {
        throw new Error("Storage unavailable");
      },
      async write() {
        throw new Error("Storage unavailable");
      },
    },
    ["en"],
  );
  await store.reload();
  assert.deepEqual(store.getSnapshot(), {
    value: null,
    ready: true,
    saving: false,
    failed: true,
  });
});
