import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { buildOfflineWorker } from "./offline-manifest.mjs";

export default defineConfig({
  plugins: [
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
