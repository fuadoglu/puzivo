# Curated media verification

P08-001, P08-002 and P08-003 passed on implementation commit `89c5d78ba08b015f3a7df6fe4f16c25caf04538d`.

| Command | Observed result |
| --- | --- |
| `pnpm --filter @puzivo/media-pipeline test` | Exit 0. Six cases covered batch isolation, database quota, per-entry progress, concurrent import, crash-safe lease expiry, invalid inputs, metadata removal, versioned crops, output hashing and deterministic profile regeneration. |
| `bash scripts/check-database.sh identity` | Exit 0. All six curated catalog compatibility cases passed on fresh and populated upgrade paths. A new revision retained the old challenge and hash. License omission and mutation of the frozen media relation were rejected. Existing restore, authorization and inactive-flag assertions passed. |
| `TURBO_FORCE=true pnpm check` | Exit 0. Workspace format, lint, typechecks and tests passed. |
| `EXPO_NO_TELEMETRY=1 TURBO_FORCE=true pnpm build && pnpm test:browser` | Exit 0. Both Hermes exports and all five Chromium smoke cases passed, including offline first play. |
| `pnpm audit --audit-level high` | Exit 0. Two moderate findings remain in the workspace. |

The local run used macOS 27.2.1 arm64, Node 24.22.2, SQLite 3.53.4, Sharp 0.35.6 and libvips 8.18.8. A single normalization run on the existing Tipsoo Lake JPEG took 266 ms and produced a 349,230-byte master and 25,376-byte thumbnail. This is one workstation observation. Hosted throughput and device performance need their release checks.

Self-review covered symlinks, path escape, hostile container formats, corrupted inputs, pixel and byte quotas, rights expiry, immutable revisions, timeout recovery and the bounded response. The curated worker runs as a separate local process with limited input and time. Sharp native code retains the operator's OS privileges, so the CLI is for approved curated sources. The local workflow needs no hosted billing. Accessibility and localization of the full Control Center remain with its UI task. An independent review was unavailable.

Hosted media intake and CDN publication still require their own work. The owner-controlled private-upload and ads switches remain off in the disposable database fixtures. [Pipeline design](../../docs/adr/0020-local-curated-pipeline.md) · [Sharp installation and dependency support](https://sharp.pixelplumbing.com/install/).
