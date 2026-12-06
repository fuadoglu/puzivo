import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { playerPalettes } from "../assets/design/player-palette.ts";
import { measureAppearance } from "./check-native-appearance.mjs";

const requireMedia = createRequire(
  new URL("../packages/media-pipeline/package.json", import.meta.url),
);
const sharp = requireMedia("sharp");

async function frame(
  appearance,
  { includeControls = true, width = 300, height = 640 } = {},
) {
  const palette = playerPalettes[appearance];
  const screenshot = sharp({
    create: { width, height, channels: 3, background: palette.background },
  });
  if (includeControls) {
    const control = await sharp({
      create: { width: 72, height: 36, channels: 3, background: palette.surface },
    }).png().toBuffer();
    screenshot.composite([{ input: control, left: 32, top: 100 }]);
  }
  return screenshot.png().toBuffer();
}

test("native screenshots match their own palette and reject a stale scheme", async () => {
  for (const appearance of ["light", "dark"]) {
    const screenshot = await frame(appearance);
    const measured = await measureAppearance(screenshot, appearance);
    assert.equal(measured.gutterMatches, 18);
    assert.ok(measured.surfacePercent >= 0.5);
    assert.equal(measured.matches, true);
    const other = appearance === "light" ? "dark" : "light";
    assert.equal((await measureAppearance(screenshot, other)).matches, false);
  }
});

test("a matching blank screen and a cropped screenshot cannot prove appearance", async () => {
  const blank = await frame("light", { includeControls: false });
  const measured = await measureAppearance(blank, "light");
  assert.equal(measured.gutterMatches, 18);
  assert.equal(measured.surfacePercent, 0);
  assert.equal(measured.matches, false);
  const clipped = await frame("dark", { includeControls: false, height: 200 });
  await assert.rejects(measureAppearance(clipped, "dark"), /portrait RGB screenshot/);
});
