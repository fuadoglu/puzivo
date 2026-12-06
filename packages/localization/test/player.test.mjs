import assert from "node:assert/strict";
import test from "node:test";
import {
  candidateLocales,
  createPlayerText,
  localeDirection,
  PhotoInputError,
  resolveLocale,
  shippedLocales,
} from "../dist/index.js";

const english = createPlayerText("en");
const candidatesForReview = candidateLocales.filter(
  (locale) => !shippedLocales.includes(locale),
);
const drafts = Object.fromEntries(
  await Promise.all(
    candidatesForReview.map(async (locale) => {
      const catalog = await import(`../dist/drafts/${locale}.js`);
      const [messages] = Object.values(catalog);
      assert.equal(Object.keys(catalog).length, 1, locale);
      return [locale, messages];
    }),
  ),
);

function tokens(message) {
  return [...message.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1]).sort();
}

function photoLimits(message) {
  return message
    .replace(/(?<=\d),(?=\d{3}\b)/g, "")
    .replace(/(\d+)\s*[万萬]/g, (_, tenThousands) =>
      String(Number(tenThousands) / 100),
    )
    .match(/\d+|JPEG|PNG|HEIF|WebP/g)
    ?.sort();
}

test("every draft covers the current player keys and named substitution parameters", () => {
  for (const [locale, catalog] of Object.entries(drafts)) {
    assert.deepEqual(
      Object.keys(catalog).sort(),
      Object.keys(english.messages).sort(),
      locale,
    );
    for (const [key, message] of Object.entries(catalog)) {
      assert.ok(message.trim(), `Empty translation: ${key}`);
      assert.deepEqual(tokens(message), tokens(english.messages[key]), key);
      if (key.endsWith("Limit")) {
        assert.deepEqual(
          photoLimits(message),
          photoLimits(english.messages[key]),
          key,
        );
      }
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
  assert.match(drafts.ar.tileLocation, /\p{Script=Arabic}/u);
  assert.notEqual(
    drafts["zh-Hans"].offlineCatalog,
    drafts["zh-Hant"].offlineCatalog,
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
