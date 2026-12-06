import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import sharp from "sharp";
import {
  createBoard,
  generateBoard,
  gridProfiles,
  isSolved,
} from "@puzivo/game-engine";
import { sha256 } from "../dist/intake.js";
import { normalize } from "../dist/processor.js";
import { profiles } from "../dist/profiles.js";
import { MediaQueue } from "../dist/queue.js";
import { processNext } from "../dist/worker.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = promisify(execFile);
const id = (number) =>
  `b0800000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const reviewedAt = "2026-01-01T00:00:00.000Z";
const rights = {
  license: "Synthetic test content",
  sourceUrl: "https://example.test/image",
  credit: "Test fixture generator",
  reviewedBy: "Authorized test operator",
  reviewedAt,
  expiresAt: null,
};
const rightsTime = Date.parse("2026-12-06T00:00:00.000Z");
const asset = (number, extra = {}) => ({
  assetId: id(number),
  revision: 1,
  file: "source.jpg",
  title: `Fixture ${number}`,
  rights,
  ...extra,
});

async function sandbox(t) {
  const path = await mkdtemp(join(tmpdir(), "puzivo-media-test-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  const batch = join(path, "batch");
  await mkdir(batch);
  return {
    path,
    batch,
    db: join(path, "private"),
    manifest: join(batch, "items.json"),
  };
}

async function photograph(path) {
  // A landscape source whose orientation metadata makes the red/top and blue/bottom halves horizontal.
  const bytes = Buffer.alloc(900 * 600 * 3);
  for (let y = 0; y < 600; y++) {
    for (let x = 0; x < 900; x++) {
      const offset = (y * 900 + x) * 3;
      bytes[offset] = y < 300 ? 215 : x % 180;
      bytes[offset + 1] = (x + y) % 100;
      bytes[offset + 2] = y < 300 ? 0 : 215;
    }
  }
  await sharp(bytes, { raw: { width: 900, height: 600, channels: 3 } })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 92 })
    .toFile(path);
}

test("bulk intake keeps good files, rejects unsafe entries, resumes after restart and binds revisions", async (t) => {
  const { path, batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  await writeFile(join(path, "outside.jpg"), "fixture");
  await symlink(join(path, "outside.jpg"), join(batch, "alias.jpg"));
  await writeFile(
    manifest,
    JSON.stringify([
      asset(1),
      asset(2, { rights: {} }),
      asset(3, { file: "../outside.jpg" }),
      asset(4, { file: "alias.jpg" }),
      asset(5, { rights: { ...rights, expiresAt: reviewedAt } }),
    ]),
  );
  let queue = new MediaQueue(db);
  assert.deepEqual(
    queue.enqueueBatch(manifest, rightsTime).map(({ state }) => state),
    ["queued", "rejected", "rejected", "rejected", "rejected"],
  );
  queue.close();

  queue = new MediaQueue(db);
  try {
    assert.equal(
      queue.enqueueBatch(manifest, rightsTime)[0].state,
      "unchanged",
    );
    assert.equal(queue.list().length, 1);
    assert.equal(
      queue.list()[0].source_hash,
      sha256(await readFile(join(batch, "source.jpg"))),
    );
    await writeFile(
      manifest,
      JSON.stringify([asset(1, { title: "Replacement" })]),
    );
    const [conflict] = queue.enqueueBatch(manifest, rightsTime);
    assert.equal(conflict.state, "rejected");
    assert.match(conflict.reason, /different content or rights/);
    assert.throws(() => queue.ready(id(1), 1), /processed/);
  } finally {
    queue.close();
  }
});

test("concurrent CLI intake creates one queue entry and persists it for the next process", async (t) => {
  const { batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  await writeFile(manifest, JSON.stringify([asset(1)]));
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      run(process.execPath, [cli, "enqueue", db, manifest]),
    ),
  );
  const states = results.map(({ stdout, stderr }) => {
    const [result] = JSON.parse(stdout);
    assert.deepEqual(JSON.parse(stderr.trim()), result);
    return result.state;
  });
  assert.deepEqual(states.sort(), [
    "queued",
    "unchanged",
    "unchanged",
    "unchanged",
  ]);
  const { stdout } = await run(process.execPath, [cli, "list", db]);
  assert.equal(JSON.parse(stdout).length, 1);
});

test("the transactional byte quota accepts the first asset and rejects over-budget candidates", async (t) => {
  const { batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  const size = (await readFile(join(batch, "source.jpg"))).length;
  await writeFile(manifest, JSON.stringify([asset(1), asset(2), asset(1)]));
  const queue = new MediaQueue(db, size + 1024);
  t.after(() => queue.close());
  const result = queue.enqueueBatch(manifest, rightsTime);
  assert.deepEqual(
    result.map(({ state }) => state),
    ["queued", "rejected", "unchanged"],
  );
  assert.match(result[1].reason, /quota/);
  assert.equal(queue.list().length, 1);
});

test("lease ownership is atomic, expires across restart, and attempts are bounded", async (t) => {
  const { batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  await writeFile(manifest, JSON.stringify([asset(1)]));
  const owner = new MediaQueue(db);
  const standby = new MediaQueue(db);
  t.after(() => {
    owner.close();
    standby.close();
  });
  owner.enqueueBatch(manifest, rightsTime);
  const original = owner.claim(100);
  assert.ok(original);
  assert.equal(standby.claim(100), null);
  const retry = standby.claim(90_101);
  assert.notEqual(retry.lease, original.lease);
  assert.equal(owner.finish(original, "invalid", 90_102), "stale");
  assert.equal(standby.finish(retry, "processing_error", 90_102), "queued");
  const last = owner.claim(90_103);
  assert.equal(owner.finish(last, "processing_error", 90_104), "failed");
  assert.equal(standby.claim(90_105), null);
  assert.deepEqual(
    owner.list().map(({ state, attempts }) => ({ state, attempts })),
    [{ state: "failed", attempts: 3 }],
  );
});

test("a source whose license expired in the queue is rejected before preparation", async (t) => {
  const { batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  const now = Date.now();
  const expired = {
    ...rights,
    reviewedAt: new Date(now - 180_000).toISOString(),
    expiresAt: new Date(now - 30_000).toISOString(),
  };
  await writeFile(manifest, JSON.stringify([asset(1, { rights: expired })]));
  const queue = new MediaQueue(db);
  t.after(() => queue.close());
  assert.equal(queue.enqueueBatch(manifest, now - 60_000)[0].state, "queued");
  assert.deepEqual(processNext(queue), {
    assetId: id(1),
    revision: 1,
    state: "rejected",
  });
  assert.throws(() => queue.ready(id(1), 1), /processed/);
});

test("isolated worker rejects malformed and oversized inputs and exports normalized, hashed crops", async (t) => {
  const { path, batch, db, manifest } = await sandbox(t);
  await photograph(join(batch, "source.jpg"));
  await writeFile(
    join(batch, "bad.jpg"),
    Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]),
  );
  await writeFile(
    join(batch, "vector.svg"),
    "<svg width='100' height='100'></svg>",
  );
  await sharp({
    create: { width: 5000, height: 5000, channels: 3, background: "white" },
  })
    .png()
    .toFile(join(batch, "huge.png"));
  await writeFile(
    manifest,
    JSON.stringify([
      asset(1, { file: "bad.jpg" }),
      asset(2, { file: "vector.svg" }),
      asset(3, { file: "huge.png" }),
      asset(4, {
        rights: { ...rights, expiresAt: "2099-12-06T00:00:00.000Z" },
      }),
    ]),
  );
  const queue = new MediaQueue(db);
  t.after(() => queue.close());
  queue.enqueueBatch(manifest, rightsTime);
  assert.deepEqual(
    Array.from({ length: 4 }, () => processNext(queue).state),
    ["rejected", "rejected", "rejected", "ready"],
  );

  const file = join(path, "prepared.json");
  const attempts = await Promise.allSettled(
    Array.from({ length: 3 }, () =>
      run(process.execPath, [cli, "prepare", db, id(4), "1", file]),
    ),
  );
  assert.equal(
    attempts.filter(({ status }) => status === "fulfilled").length,
    1,
  );
  const exported = await readFile(file, "utf8");
  const output = JSON.parse(exported);
  assert.equal(
    output.sourceSha256,
    sha256(await readFile(join(batch, "source.jpg"))),
  );
  assert.deepEqual(output.details.crop, {
    left: 0,
    top: 0,
    width: 600,
    height: 900,
  });
  for (const [name, width, height] of [
    ["master", 1080, 1620],
    ["thumbnail", 270, 405],
  ]) {
    const bytes = Buffer.from(output[name], "base64");
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, width);
    assert.equal(metadata.height, height);
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.icc, undefined);
    assert.equal(sha256(bytes), output.details[name].sha256);
    assert.equal(bytes.length, output.details[name].bytes);
  }
  const image = Buffer.from(output.master, "base64");
  const left = await sharp(image)
    .extract({ left: 35, top: 650, width: 1, height: 1 })
    .raw()
    .toBuffer();
  const right = await sharp(image)
    .extract({ left: 1040, top: 650, width: 1, height: 1 })
    .raw()
    .toBuffer();
  assert.ok(left[2] > left[0], "blue lower rows rotate to the left");
  assert.ok(right[0] > right[2], "red upper rows rotate to the right");

  const preview = join(path, "preview.webp");
  await run(process.execPath, [cli, "preview", db, id(4), "1", preview]);
  assert.equal(
    sha256(await readFile(preview)),
    output.details.thumbnail.sha256,
  );
  await assert.rejects(
    run(process.execPath, [cli, "prepare", db, id(4), "1", file]),
  );
  assert.throws(
    () => queue.ready(id(4), 1, Date.parse("2099-12-06T00:00:00.000Z")),
    /license review/,
  );
  assert.equal(await readFile(file, "utf8"), exported);
  assert.ok(
    (await readdir(path)).every((entry) => !entry.startsWith(".puzivo-media-")),
  );
  const rejected = spawnSync(process.execPath, [
    cli,
    "prepare",
    db,
    id(3),
    "1",
    join(path, "invalid.json"),
  ]);
  assert.equal(rejected.status, 1);
});

test("six deterministic profiles use exact crop geometry and old artifacts survive recropping", async (t) => {
  const { batch, db, manifest } = await sandbox(t);
  const path = join(batch, "source.jpg");
  await photograph(path);
  await writeFile(
    manifest,
    JSON.stringify([
      asset(1),
      asset(1, {
        revision: 2,
        crop: { left: 30, top: 45, width: 540, height: 810 },
      }),
    ]),
  );
  const queue = new MediaQueue(db);
  t.after(() => queue.close());
  queue.enqueueBatch(manifest, rightsTime);
  assert.equal(processNext(queue).state, "ready");
  const original = queue.ready(id(1), 1);
  assert.equal(processNext(queue).state, "ready");
  const updated = queue.ready(id(1), 2);
  assert.notEqual(
    original.details.master.sha256,
    updated.details.master.sha256,
  );
  assert.deepEqual(queue.ready(id(1), 1), original);
  const repeated = await normalize(await readFile(path), null);
  assert.equal(sha256(repeated.master), original.details.master.sha256);
  assert.deepEqual(repeated.details, original.details);
  const bitmap = await sharp(original.master).greyscale().raw().toBuffer();
  assert.deepEqual(
    profiles(original.details.master.sha256, bitmap),
    original.details.profiles,
  );

  assert.deepEqual(
    original.details.profiles.map(({ grid }) => grid),
    Object.keys(gridProfiles),
  );
  for (const { grid, crop, rows, columns, seed, minimumSwaps } of original
    .details.profiles) {
    assert.equal(crop.width * rows, crop.height * columns);
    assert.ok(crop.left + crop.width <= 1080 && crop.top + crop.height <= 1620);
    assert.ok(!isSolved(createBoard(grid, generateBoard(grid, seed).tiles)));
    assert.ok(minimumSwaps > 0 && minimumSwaps < rows * columns);
  }
});
