import { createHash } from "node:crypto";

const maxFiles = 64;
const maxBytes = 12 * 1024 * 1024;

export function buildOfflineWorker(bundle, worker) {
  if (!bundle["index.html"]) throw new Error("Missing offline HTML shell");
  const paths = Object.keys(bundle).sort();
  if (paths.length > maxFiles) {
    throw new Error(
      `Offline release has ${paths.length} files (limit ${maxFiles})`,
    );
  }
  let totalBytes = 0;
  const files = paths.map((path) => {
    const entry = bundle[path];
    const source = entry.type === "asset" ? entry.source : entry.code;
    totalBytes += Buffer.byteLength(source);
    const digest = createHash("sha256").update(source).digest("base64");
    return [path, `sha256-${digest}`];
  });
  if (totalBytes > maxBytes) {
    throw new Error(
      `Offline release has ${totalBytes} bytes (limit ${maxBytes})`,
    );
  }
  const manifest = JSON.stringify(files);
  const buildId = createHash("sha256")
    .update(worker)
    .update(manifest)
    .digest("hex")
    .slice(0, 20);
  return `const BUILD_ID = ${JSON.stringify(buildId)};\nconst BUILD_FILES = ${manifest};\n${worker}`;
}
