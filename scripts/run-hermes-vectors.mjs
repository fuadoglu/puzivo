import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const binary = process.env.HERMES_BIN;
if (!binary) {
  throw new Error("Set HERMES_BIN to a standalone Hermes executable from the pinned React Native release.");
}
const harness = fileURLToPath(new URL("../tests/hermes/dist/vectors.js", import.meta.url));
const result = spawnSync(binary, [harness], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
