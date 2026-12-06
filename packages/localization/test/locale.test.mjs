import assert from "node:assert/strict";
import test from "node:test";
import {
  candidateLocales,
  localeDirection,
  resolveLocale,
  shippedLocales,
} from "../dist/index.js";

test("the product candidate list contains 30 distinct canonical language tags", () => {
  assert.deepEqual(
    Intl.getCanonicalLocales(candidateLocales),
    candidateLocales,
  );
  assert.equal(candidateLocales.length, 30);
  for (const manualLocale of candidateLocales) {
    assert.equal(
      resolveLocale({ deviceLocales: [], manualLocale }, candidateLocales),
      manualLocale,
    );
  }
});

test("manual, ordered device, country and English fallbacks run in order", () => {
  const preferences = {
    manualLocale: "pt-BR",
    deviceLocales: ["zz-ZZ", "tr-TR", "az-Latn-AZ"],
    countryFallbackLocale: "de-AT",
  };
  assert.equal(resolveLocale(preferences, candidateLocales), "pt");
  assert.equal(
    resolveLocale({ ...preferences, manualLocale: null }, candidateLocales),
    "tr",
  );
  assert.equal(
    resolveLocale({ ...preferences, manualLocale: "de_DE" }, candidateLocales),
    "tr",
  );
  assert.equal(
    resolveLocale(
      { ...preferences, manualLocale: "xx", deviceLocales: [] },
      candidateLocales,
    ),
    "de",
  );
  assert.equal(
    resolveLocale(
      { deviceLocales: ["_bad"], countryFallbackLocale: "gsw-CH" },
      candidateLocales,
    ),
    "en",
  );
});

test("catalog lookup canonicalizes case, legacy tags and Unicode extensions", () => {
  for (const [tag, expected] of [
    ["FR-ca-u-nu-latn", "fr"],
    ["iw-IL", "he"],
    ["in-ID", "id"],
    ["en-US-posix", "en"],
    ["ES-419-x-provider", "es"],
    ["zz", "az"],
    ["tr--TR", "az"],
    ["tr/../../", "az"],
  ]) {
    assert.equal(
      resolveLocale({ deviceLocales: [tag, "az"] }, candidateLocales),
      expected,
      tag,
    );
  }
});

test("Chinese script takes precedence over the region and stays distinct", () => {
  for (const [tag, expected] of [
    ["zh", "zh-Hans"],
    ["zh-CN", "zh-Hans"],
    ["zh-HK", "zh-Hant"],
    ["zh-MO", "zh-Hant"],
    ["zh-TW", "zh-Hant"],
    ["zh-Hans-TW", "zh-Hans"],
    ["zh-Hant-CN", "zh-Hant"],
    ["zh-Latn-CN", "en"],
  ]) {
    assert.equal(
      resolveLocale({ deviceLocales: [tag] }, candidateLocales),
      expected,
      tag,
    );
  }
  assert.equal(
    resolveLocale({ deviceLocales: ["zh-HK", "en-GB"] }, ["en", "zh-Hans"]),
    "en",
  );
});

test("localization uses shipped catalogs and derives direction from the selected catalog", () => {
  assert.deepEqual(shippedLocales, ["en"]);
  const preferences = {
    manualLocale: "ar-EG",
    deviceLocales: ["he", "en-GB"],
    countryFallbackLocale: "fa",
  };
  assert.equal(resolveLocale(preferences), "en");
  assert.equal(localeDirection(resolveLocale(preferences)), "ltr");
  assert.equal(
    localeDirection(resolveLocale(preferences, candidateLocales)),
    "rtl",
  );
  assert.deepEqual(
    candidateLocales.filter((locale) => localeDirection(locale) === "rtl"),
    ["ar", "fa", "he", "ur"],
  );
});
