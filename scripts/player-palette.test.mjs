import assert from "node:assert/strict";
import { test } from "node:test";
import {
  playerPalettes,
  playerTouchTarget,
} from "../assets/design/player-palette.ts";

function luminance(color) {
  const components = color.slice(1).match(/../g).map((hex) => {
    const channel = Number.parseInt(hex, 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return components[0] * 0.2126 + components[1] * 0.7152 + components[2] * 0.0722;
}

function contrast(first, second) {
  const light = luminance(first);
  const dark = luminance(second);
  return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
}

test("player text, button boundaries and focus meet contrast minimums in both appearances", () => {
  for (const [name, palette] of Object.entries(playerPalettes)) {
    const pairs = [
      ["foreground", "background", 4.5],
      ["foreground", "surface", 4.5],
      ["muted", "background", 4.5],
      ["accent", "background", 4.5],
      ["accentText", "accent", 4.5],
      ["border", "surface", 3],
      ["border", "background", 3],
      ["accent", "surface", 3],
    ];
    for (const [first, second, required] of pairs) {
      const ratio = contrast(palette[first], palette[second]);
      assert.ok(ratio >= required, `${name} ${first} and ${second}: ${ratio}`);
    }
  }
  assert.ok(playerTouchTarget >= 48);
});
