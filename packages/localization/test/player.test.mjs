import assert from "node:assert/strict";
import test from "node:test";
import { azerbaijani } from "../dist/drafts/az.js";
import { turkish } from "../dist/drafts/tr.js";
import {
  createPlayerText,
  PhotoInputError,
  resolveLocale,
} from "../dist/index.js";

const english = createPlayerText("en");

function tokens(message) {
  return [...message.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1]).sort();
}

test("Azerbaijani and Turkish drafts cover the player keys and substitution parameters", () => {
  for (const catalog of [azerbaijani, turkish]) {
    assert.deepEqual(
      Object.keys(catalog).sort(),
      Object.keys(english.messages).sort(),
    );
    for (const [key, message] of Object.entries(catalog)) {
      assert.ok(message.trim(), `Empty translation: ${key}`);
      assert.deepEqual(tokens(message), tokens(english.messages[key]), key);
      if (key !== "gridSize")
        assert.notEqual(message, english.messages[key], key);
    }
  }
});

test("a draft locale falls back to the shipped catalog and numbers", () => {
  for (const deviceLocale of ["az", "tr", "ar"]) {
    assert.equal(resolveLocale({ deviceLocales: [deviceLocale] }), "en");
    const fallback = createPlayerText(deviceLocale);
    assert.deepEqual(fallback.messages, english.messages);
    assert.equal(fallback.tileLocation(12, 4, 2), "Piece 12, row 4, column 2");
  }
});

test("tile labels, difficulty labels, and progress preserve usable English", () => {
  assert.equal(english.tileLocation(6, 3, 2), "Piece 6, row 3, column 2");
  assert.equal(english.gridSize(4, 6), "4 × 6");
  assert.equal(english.gridSize(4, 6, true), "4 × 6 pieces");
  assert.equal(
    english.progress("volatile"),
    "Progress cannot be saved on this device.",
  );
  assert.equal(english.progress("ready"), null);
  assert.equal(english.progress("saving"), null);
});

test("known photo validation failures are actionable and unexpected errors stay private", () => {
  assert.equal(
    english.photoOpenError(new PhotoInputError("nativePhotoFormatLimit")),
    "Choose a JPEG, PNG, HEIF or WebP photo.",
  );
  assert.equal(
    english.photoOpenError(new Error("private-file-name.png")),
    "This photo could not be opened.",
  );
});
