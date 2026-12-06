import { randomUUID } from "node:crypto";
import { closeSync, lstatSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  type Candidate,
  InvalidMedia,
  maxSourceBytes,
  readBoundedFile,
  readCandidate,
  sha256,
  sourcePath,
  verifyRights,
} from "./intake.js";

const quota = 512 * 1024 * 1024;
const maxAttempts = 3;
const leaseMs = 90_000;
const batchSize = 50;
const maxManifestBytes = 256 * 1024;

type IntakeOutcome =
  | { entry: number; state: "rejected"; reason: string }
  | {
      entry: number;
      state: "queued" | "unchanged";
      assetId: string;
      revision: number;
    };

export type Lease = {
  asset_id: string;
  revision: number;
  candidate: string;
  source: Uint8Array;
  source_hash: string;
  lease: string;
};

export type Processed = {
  master: Uint8Array;
  thumbnail: Uint8Array;
  details: string;
};

export class MediaQueue {
  private readonly db: DatabaseSync;

  constructor(
    directory: string,
    private readonly byteLimit = quota,
  ) {
    if (!Number.isInteger(byteLimit) || byteLimit < 1 || byteLimit > quota)
      throw new InvalidMedia("Invalid local media quota");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const folder = lstatSync(directory);
    if (
      !folder.isDirectory() ||
      (process.getuid && folder.uid !== process.getuid()) ||
      (folder.mode & 0o077) !== 0
    )
      throw new Error(
        "Media directory must be private and owned by the operator",
      );
    const filename = join(directory, "curated-media.sqlite");
    try {
      closeSync(openSync(filename, "wx", 0o600));
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "EEXIST"
      )
        throw error;
    }
    const file = lstatSync(filename);
    if (
      !file.isFile() ||
      (process.getuid && file.uid !== process.getuid()) ||
      (file.mode & 0o077) !== 0
    )
      throw new Error(
        "Media database must be private and owned by the operator",
      );
    this.db = new DatabaseSync(filename, { timeout: 5000, defensive: true });
    try {
      this.db.exec(`
        PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS assets (
          asset_id TEXT NOT NULL,
          revision INTEGER NOT NULL CHECK (revision > 0),
          source BLOB NOT NULL CHECK (length(source) BETWEEN 1 AND ${maxSourceBytes}),
          source_hash TEXT NOT NULL,
          candidate TEXT NOT NULL,
          state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','ready','rejected','failed')),
          attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND ${maxAttempts}),
          lease TEXT, expires INTEGER, failure TEXT,
          master BLOB, thumbnail BLOB, details TEXT,
          PRIMARY KEY (asset_id, revision),
          CHECK ((state = 'running') = (lease IS NOT NULL AND expires IS NOT NULL)),
          CHECK ((state = 'ready') = (master IS NOT NULL AND thumbnail IS NOT NULL AND details IS NOT NULL))
        ) STRICT;
      `);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close() {
    this.db.close();
  }

  private write<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = operation();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private checkQuota(extra: number) {
    const total = this.db
      .prepare(
        "SELECT coalesce(sum(length(source)+coalesce(length(master),0)+coalesce(length(thumbnail),0)+length(CAST(candidate AS BLOB))+coalesce(length(CAST(details AS BLOB)),0)),0) AS total FROM assets",
      )
      .get()?.total;
    if (typeof total !== "number" || total + extra > this.byteLimit)
      throw new InvalidMedia("Curated media quota exceeded");
  }

  private enqueue(candidate: Candidate, source: Buffer) {
    const { assetId, revision } = candidate;
    const sourceHash = sha256(source);
    const metadata = JSON.stringify(candidate);
    return this.write(() => {
      const existing = this.db
        .prepare(
          "SELECT source_hash,candidate FROM assets WHERE asset_id=? AND revision=?",
        )
        .get(assetId, revision);
      if (existing) {
        if (
          existing.source_hash !== sourceHash ||
          existing.candidate !== metadata
        )
          throw new InvalidMedia(
            "Asset revision already exists with different content or rights",
          );
        return "unchanged" as const;
      }
      this.checkQuota(source.length + Buffer.byteLength(metadata));
      this.db
        .prepare(
          "INSERT INTO assets(asset_id,revision,source,source_hash,candidate) VALUES(?,?,?,?,?)",
        )
        .run(assetId, revision, source, sourceHash, metadata);
      return "queued" as const;
    });
  }

  enqueueBatch(
    manifest: string,
    now = Date.now(),
    onEntry?: (outcome: IntakeOutcome) => void,
  ) {
    const entries: unknown = JSON.parse(
      readBoundedFile(manifest, maxManifestBytes).toString("utf8"),
    );
    if (
      !Array.isArray(entries) ||
      !entries.length ||
      entries.length > batchSize
    )
      throw new InvalidMedia("A media manifest must contain 1 to 50 entries");
    const outcomes: IntakeOutcome[] = [];

    for (const [index, entry] of entries.entries()) {
      let outcome: IntakeOutcome;
      try {
        const { candidate, file } = readCandidate(entry, now);
        const input = readBoundedFile(
          sourcePath(manifest, file),
          maxSourceBytes,
        );
        const state = this.enqueue(candidate, input);
        outcome = {
          entry: index + 1,
          assetId: candidate.assetId,
          revision: candidate.revision,
          state,
        };
      } catch (error) {
        if (error instanceof InvalidMedia) {
          outcome = {
            entry: index + 1,
            state: "rejected",
            reason: error.message,
          };
        } else if (
          error instanceof Error &&
          "code" in error &&
          ["ENOENT", "ELOOP", "EACCES", "ENOTDIR"].includes(String(error.code))
        ) {
          outcome = {
            entry: index + 1,
            state: "rejected",
            reason: "Image file is unavailable",
          };
        } else {
          throw error;
        }
      }
      outcomes.push(outcome);
      onEntry?.(outcome);
    }
    return outcomes;
  }

  list() {
    return this.db
      .prepare(
        "SELECT asset_id,revision,source_hash,state,attempts,failure FROM assets ORDER BY asset_id,revision",
      )
      .all();
  }

  claim(now = Date.now()): Lease | null {
    return this.write(() => {
      this.db
        .prepare(`UPDATE assets SET state='failed',lease=NULL,expires=NULL,failure='attempt_limit'
        WHERE state='running' AND expires<=? AND attempts>=?`)
        .run(now, maxAttempts);
      const row = this.db
        .prepare(`UPDATE assets SET state='running',lease=?,expires=?,attempts=attempts+1
        WHERE (asset_id,revision) = (SELECT asset_id,revision FROM assets
          WHERE state='queued' OR (state='running' AND expires<=?)
          ORDER BY rowid LIMIT 1)
        RETURNING asset_id,revision,candidate,source,source_hash,lease`)
        .get(randomUUID(), now + leaseMs, now);
      return row ? (row as unknown as Lease) : null;
    });
  }

  finish(
    lease: Lease,
    output: Processed | "invalid" | "processing_error",
    now = Date.now(),
  ) {
    return this.write(() => {
      const current = this.db
        .prepare(`SELECT attempts FROM assets
        WHERE asset_id=? AND revision=? AND lease=? AND state='running' AND expires>?`)
        .get(lease.asset_id, lease.revision, lease.lease, now);
      if (!current || typeof current.attempts !== "number") return "stale";
      let state = "ready";
      let failure = null;
      if (typeof output === "string") {
        state =
          output === "invalid"
            ? "rejected"
            : current.attempts >= maxAttempts
              ? "failed"
              : "queued";
        failure = output;
      } else {
        try {
          this.checkQuota(
            output.master.length +
              output.thumbnail.length +
              Buffer.byteLength(output.details),
          );
        } catch (error) {
          if (!(error instanceof InvalidMedia)) throw error;
          state = "failed";
          failure = "quota";
        }
      }
      const accepted =
        state === "ready" && typeof output !== "string" ? output : null;
      this.db
        .prepare(`UPDATE assets SET state=?,lease=NULL,expires=NULL,failure=?,master=?,thumbnail=?,details=?
        WHERE asset_id=? AND revision=?`)
        .run(
          state,
          failure,
          accepted?.master ?? null,
          accepted?.thumbnail ?? null,
          accepted?.details ?? null,
          lease.asset_id,
          lease.revision,
        );
      return state;
    });
  }

  ready(assetId: string, revision: number, now = Date.now()) {
    const row = this.db
      .prepare(`SELECT candidate,source_hash,master,thumbnail,details
      FROM assets WHERE asset_id=? AND revision=? AND state='ready'`)
      .get(assetId, revision);
    if (
      !row ||
      typeof row.candidate !== "string" ||
      typeof row.details !== "string" ||
      typeof row.source_hash !== "string" ||
      !(row.master instanceof Uint8Array) ||
      !(row.thumbnail instanceof Uint8Array)
    )
      throw new InvalidMedia("A processed asset revision is required");
    const candidate = JSON.parse(row.candidate) as Candidate;
    verifyRights(candidate.rights, now);
    const details = JSON.parse(row.details) as {
      master?: { sha256?: string };
      thumbnail?: { sha256?: string };
    } | null;
    if (
      details?.master?.sha256 !== sha256(row.master) ||
      details?.thumbnail?.sha256 !== sha256(row.thumbnail)
    )
      throw new InvalidMedia("Processed asset hash mismatch");
    return {
      candidate,
      sourceSha256: row.source_hash,
      master: Buffer.from(row.master),
      thumbnail: Buffer.from(row.thumbnail),
      details,
    };
  }
}
