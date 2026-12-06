import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { playerPalettes } from "../assets/design/player-palette.ts";

const requireMedia = createRequire(
  new URL("../packages/media-pipeline/package.json", import.meta.url),
);
const sharp = requireMedia("sharp");

function rgb(hex) {
  return [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  );
}

export async function measureAppearance(screenshot, appearance) {
  assert.ok(Object.hasOwn(playerPalettes, appearance), "unknown appearance");
  const palette = playerPalettes[appearance];
  const { data, info } = await sharp(screenshot)
    .resize({ width: 300, withoutEnlargement: true, kernel: "nearest" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  assert.ok(
    width >= 200 && height > width && channels === 3,
    "expected a portrait RGB screenshot",
  );

  const background = rgb(palette.background);
  const surface = rgb(palette.surface);
  function matches(x, y, expected) {
    const offset = (y * width + x) * channels;
    return expected.every(
      (value, channel) => Math.abs(data[offset + channel] - value) <= 8,
    );
  }

  // The starter screen has a permanent horizontal gutter outside the controls and photo.
  let gutterMatches = 0;
  for (const row of [0.27, 0.5, 0.73]) {
    for (const column of [0.01, 0.02, 0.03, 0.97, 0.98, 0.99]) {
      if (matches(Math.floor(width * column), Math.floor(height * row), background)) {
        gutterMatches++;
      }
    }
  }

  // Look for button-surface pixels across the content so the check can tolerate platform layout differences.
  let surfaceMatches = 0;
  let samples = 0;
  for (let y = Math.floor(height * 0.12); y < height * 0.88; y += 2) {
    for (let x = Math.floor(width * 0.05); x < width * 0.95; x += 2) {
      samples++;
      if (matches(x, y, surface)) surfaceMatches++;
    }
  }
  const surfacePercent = (100 * surfaceMatches) / samples;
  return {
    gutterMatches,
    surfacePercent,
    matches: gutterMatches >= 16 && surfacePercent >= 0.5,
  };
}

async function verifyAppearance(platform, device, directory) {
  // This changes the system setting on an isolated hosted test device.
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.ok(directory && device, "expected the disposable device and artifact directory");
  assert.ok(
    (platform === "ios" && /^[0-9a-f-]{36}$/i.test(device)) ||
      (platform === "android" && /^emulator-[0-9]+$/.test(device)),
    "expected a simulator or emulator identifier",
  );
  await mkdir(directory, { recursive: true });

  function setAppearance(appearance) {
    if (platform === "ios") {
      execFileSync("xcrun", ["simctl", "ui", device, "appearance", appearance], {
        stdio: "inherit",
      });
    } else {
      const mode = appearance === "dark" ? "yes" : "no";
      execFileSync("adb", ["-s", device, "shell", "cmd", "uimode", "night", mode], {
        stdio: "inherit",
      });
    }
  }

  function runFlow(name, file) {
    execFileSync(
      "maestro",
      ["--device", device, "test", "--test-output-dir", join(directory, name), file],
      { stdio: "inherit" },
    );
  }

  async function confirmFrame(name, appearance) {
    const screenshot = join(directory, `${name}.png`);
    let result;
    for (let attempt = 0; attempt < 15; attempt++) {
      if (platform === "ios") {
        execFileSync("xcrun", ["simctl", "io", device, "screenshot", screenshot], {
          stdio: "pipe",
        });
      } else {
        const png = execFileSync("adb", ["-s", device, "exec-out", "screencap", "-p"], {
          maxBuffer: 16 * 1024 * 1024,
        });
        await writeFile(screenshot, png);
      }
      result = await measureAppearance(screenshot, appearance);
      if (result.matches) break;
      await delay(1000);
    }
    const detail = `${name}: ${result.gutterMatches}/18 background samples, ${result.surfacePercent.toFixed(2)}% control surface`;
    assert.ok(result.matches, detail);
    console.log(detail);
  }

  setAppearance("light");
  runFlow("save", "tests/native/prepare-saved-starter.yaml");
  await confirmFrame("light", "light");
  setAppearance("dark");
  await confirmFrame("dark", "dark");
  runFlow("resume", "tests/native/appearance-resume.yaml");
  setAppearance("light");
  await confirmFrame("restored-light", "light");
}

if (import.meta.main) await verifyAppearance(...process.argv.slice(2));
