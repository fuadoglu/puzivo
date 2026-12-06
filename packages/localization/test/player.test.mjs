import assert from "node:assert/strict";
import test from "node:test";
import { arabic } from "../dist/drafts/ar.js";
import { azerbaijani } from "../dist/drafts/az.js";
import { german } from "../dist/drafts/de.js";
import { spanish } from "../dist/drafts/es.js";
import { french } from "../dist/drafts/fr.js";
import { russian } from "../dist/drafts/ru.js";
import { turkish } from "../dist/drafts/tr.js";
import { simplifiedChinese } from "../dist/drafts/zh-Hans.js";
import { traditionalChinese } from "../dist/drafts/zh-Hant.js";
import {
  candidateLocales,
  createPlayerText,
  localeDirection,
  PhotoInputError,
  resolveLocale,
} from "../dist/index.js";

const english = createPlayerText("en");
const drafts = {
  ar: arabic,
  az: azerbaijani,
  de: german,
  es: spanish,
  fr: french,
  ru: russian,
  tr: turkish,
  "zh-Hans": simplifiedChinese,
  "zh-Hant": traditionalChinese,
};

function tokens(message) {
  return [...message.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1]).sort();
}

test("every draft covers the current player keys and named substitution parameters", () => {
  for (const [locale, catalog] of Object.entries(drafts)) {
    assert.ok(candidateLocales.includes(locale));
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
  for (const deviceLocale of Object.keys(drafts)) {
    assert.equal(resolveLocale({ deviceLocales: [deviceLocale] }), "en");
    const fallback = createPlayerText(deviceLocale);
    assert.deepEqual(fallback.messages, english.messages);
    assert.equal(fallback.tileLocation(12, 4, 2), "Piece 12, row 4, column 2");
  }
});

test("the draft scripts support independent directions and Chinese regional lookup", () => {
  assert.equal(localeDirection("ar"), "rtl");
  assert.equal(localeDirection("zh-Hans"), "ltr");
  assert.equal(localeDirection("zh-Hant"), "ltr");
  assert.match(arabic.tileLocation, /\p{Script=Arabic}/u);
  assert.notEqual(
    simplifiedChinese.offlineCatalog,
    traditionalChinese.offlineCatalog,
  );
  const available = ["en", "zh-Hans", "zh-Hant"];
  assert.equal(
    resolveLocale({ deviceLocales: ["zh-CN"] }, available),
    "zh-Hans",
  );
  assert.equal(
    resolveLocale({ deviceLocales: ["zh-TW"] }, available),
    "zh-Hant",
  );
  assert.equal(
    resolveLocale({ deviceLocales: ["zh-Hans-TW"] }, available),
    "zh-Hans",
  );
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
