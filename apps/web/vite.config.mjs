import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import {
  photoControls,
  playerPalettes,
  playerTouchTarget,
} from "../../assets/design/player-palette.ts";
import { buildOfflineWorker } from "./offline-manifest.mjs";

const paletteModule = "virtual:player-palette.css";
const resolvedPaletteModule = `\0${paletteModule}`;

function paletteCss(appearance) {
  const colors = {
    ...playerPalettes[appearance],
    photoSeam: photoControls.seam,
    photoHighlight: photoControls.highlight,
    photoFocus: photoControls.focus,
  };
  const properties = Object.entries(colors).map(([name, value]) => {
    const property = name.replace(
      /[A-Z]/g,
      (letter) => `-${letter.toLowerCase()}`,
    );
    return `--${property}: ${value};`;
  });
  return `:root { color-scheme: ${appearance}; --touch-target: ${playerTouchTarget}px; ${properties.join(" ")} }`;
}

export default defineConfig({
  plugins: [
    {
      name: "puzivo-player-palette",
      resolveId(id) {
        if (id === paletteModule) return resolvedPaletteModule;
      },
      load(id) {
        if (id === resolvedPaletteModule) {
          return `${paletteCss("dark")} @media (prefers-color-scheme: light) { ${paletteCss("light")} }`;
        }
      },
    },
    {
      name: "puzivo-offline-shell",
      apply: "build",
      generateBundle: {
        order: "post",
        handler(_options, bundle) {
          const worker = readFileSync(
            new URL("./offline-worker.js", import.meta.url),
            "utf8",
          );
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: buildOfflineWorker(bundle, worker),
          });
        },
      },
    },
  ],
});
