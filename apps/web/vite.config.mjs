import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    {
      name: "puzivo-offline-shell",
      apply: "build",
      generateBundle: {
        order: "post",
        handler(_options, bundle) {
          if (!bundle["index.html"]) this.error("Missing offline HTML shell");
          const worker = readFileSync(
            new URL("./offline-worker.js", import.meta.url),
            "utf8",
          );
          const files = Object.keys(bundle).sort();
          const hash = createHash("sha256").update(worker);
          for (const file of files) {
            const entry = bundle[file];
            hash
              .update(file)
              .update(entry.type === "asset" ? entry.source : entry.code);
          }
          const buildId = hash.digest("hex").slice(0, 20);
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: `const BUILD_ID = ${JSON.stringify(buildId)};\nconst BUILD_FILES = ${JSON.stringify(files)};\n${worker}`,
          });
        },
      },
    },
  ],
});
