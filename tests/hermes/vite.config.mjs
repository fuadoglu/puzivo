import { fileURLToPath } from "node:url";

export default {
  build: {
    target: "es2022",
    lib: {
      entry: fileURLToPath(new URL("vectors.mjs", import.meta.url)),
      name: "PuzivoVectors",
      formats: ["iife"],
      fileName: () => "vectors.js",
    },
    outDir: fileURLToPath(new URL("dist", import.meta.url)),
    emptyOutDir: true,
    minify: false,
  },
};
