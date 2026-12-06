import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../assets/starter/", import.meta.url);
const pack = JSON.parse(readFileSync(new URL("pack.json", root), "utf8"));
const digest = /^[a-f0-9]{64}$/;

function verifyImage(path, image) {
  assert.equal(image.file, path);
  const stored = readFileSync(new URL(path, root));
  assert.equal(stored.length, image.bytes, path);
  assert.equal(
    createHash("sha256").update(stored).digest("hex"),
    image.sha256,
    path,
  );
  return stored.length;
}

test("the approved starter pack is complete, immutable and within the image budget", () => {
  assert.equal(pack.reviewStatus, "OWNER_APPROVED");
  assert.ok(pack.photos.length >= 20 && pack.photos.length <= 30);
  assert.equal(pack.photos[0].id, "tipsoo-lake");
  assert.equal(new Set(pack.photos.map((photo) => photo.id)).size, pack.photos.length);
  const expectedFiles = new Set();
  const expectedPreviews = new Set();
  const distinctPortraits = new Set();
  let bytes = 0;
  for (const { id, title, alt, source, portrait, thumbnail } of pack.photos) {
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(title.trim() && alt.trim() && source.credit.trim(), id);
    assert.equal(source.rights, "Public domain:Full Granting Rights");
    assert.match(source.sha256, digest);
    assert.equal(
      source.recordUrl,
      `https://npgallery.nps.gov/AssetDetail/${source.assetId}`,
    );
    assert.equal(new URL(source.jpegUrl).origin, "https://npgallery.nps.gov");
    assert.equal(portrait.width * 3, portrait.height * 2, id);
    const file = id === "tipsoo-lake" ? "tipsoo-lake.jpg" : `pack/${id}.webp`;
    if (file.startsWith("pack/")) expectedFiles.add(file.slice(5));
    bytes += verifyImage(file, portrait);
    assert.deepEqual([thumbnail.width, thumbnail.height], [270, 405], id);
    const preview = `${id}.webp`;
    expectedPreviews.add(preview);
    bytes += verifyImage(`thumbs/${preview}`, thumbnail);
    distinctPortraits.add(portrait.sha256);
  }
  assert.deepEqual(new Set(readdirSync(new URL("pack/", root))), expectedFiles);
  assert.deepEqual(new Set(readdirSync(new URL("thumbs/", root))), expectedPreviews);
  assert.equal(distinctPortraits.size, pack.photos.length);
  assert.ok(bytes <= 12 * 1024 * 1024);
});
