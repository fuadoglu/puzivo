import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  type Candidate,
  InvalidMedia,
  sha256,
  verifyRights,
} from "./intake.js";
import type { Lease, MediaQueue, Processed } from "./queue.js";

const decoder = fileURLToPath(new URL("./decode.js", import.meta.url));

function decode(lease: Lease): Processed | "invalid" | "processing_error" {
  if (sha256(lease.source) !== lease.source_hash) return "invalid";
  const candidate = JSON.parse(lease.candidate) as Candidate;
  try {
    verifyRights(candidate.rights, Date.now());
  } catch (error) {
    if (error instanceof InvalidMedia) return "invalid";
    throw error;
  }
  const child = spawnSync(
    process.execPath,
    ["--max-old-space-size=96", decoder, JSON.stringify(candidate.crop)],
    {
      input: lease.source,
      timeout: 30_000,
      killSignal: "SIGKILL",
      maxBuffer: 2 * 1024 * 1024,
      encoding: "utf8",
      env: {},
    },
  );
  if (child.status === 2) return "invalid";
  if (child.status !== 0 || child.error) return "processing_error";
  try {
    verifyRights(candidate.rights, Date.now());
    const value = JSON.parse(child.stdout);
    const master = Buffer.from(value.master, "base64");
    const thumbnail = Buffer.from(value.thumbnail, "base64");
    if (
      sha256(master) !== value.details.master.sha256 ||
      sha256(thumbnail) !== value.details.thumbnail.sha256
    )
      return "processing_error";
    return { master, thumbnail, details: JSON.stringify(value.details) };
  } catch (error) {
    return error instanceof InvalidMedia ? "invalid" : "processing_error";
  }
}

export function processNext(queue: MediaQueue) {
  const job = queue.claim();
  if (!job) return null;
  const state = queue.finish(job, decode(job));
  return { assetId: job.asset_id, revision: job.revision, state };
}
