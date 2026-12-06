import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOfflineWorker } from "./offline-manifest.mjs";

const shell = { type: "asset", source: "" };

test("the manifest is deterministic and changes when a response changes", () => {
  const page = { type: "asset", source: "é" };
  const script = { type: "chunk", code: "export {}" };
  const worker = "/* worker */";
  const first = buildOfflineWorker(
    { "index.html": page, "a.js": script },
    worker,
  );
  assert.equal(
    first,
    buildOfflineWorker({ "a.js": script, "index.html": page }, worker),
  );
  assert.notEqual(
    first,
    buildOfflineWorker({ "index.html": shell, "a.js": script }, worker),
  );
  assert.notEqual(
    first,
    buildOfflineWorker({ "index.html": page, "a.js": script }, "/* changed */"),
  );
});

test("the offline build rejects an absent shell and too many files", () => {
  assert.throws(() => buildOfflineWorker({}, ""), /Missing offline HTML shell/);
  const bundle = { "index.html": shell };
  for (let index = 0; index < 63; index++) bundle[`${index}.webp`] = shell;
  assert.doesNotThrow(() => buildOfflineWorker(bundle, ""));
  bundle["63.webp"] = shell;
  assert.throws(() => buildOfflineWorker(bundle, ""), /65 files \(limit 64\)/);
});

test("the byte ceiling includes multibyte strings and binary assets", () => {
  const size = 12 * 1024 * 1024;
  const bundle = {
    "index.html": { type: "asset", source: "é" },
    "cover.webp": { type: "asset", source: new Uint8Array(size - 2) },
  };
  assert.doesNotThrow(() => buildOfflineWorker(bundle, ""));
  bundle["index.html"].source += "!";
  assert.throws(() => buildOfflineWorker(bundle, ""), /12582913 bytes/);
});
