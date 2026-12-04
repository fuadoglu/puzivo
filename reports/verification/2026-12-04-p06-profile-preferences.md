# P06 profile preference verification, 2026-12-04

Revision `30099c723a63a935d7d31d81d3f047654a171bea`. Tests used Node 24.22.2 and pnpm 11.27.0 on macOS arm64 with disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 239 checks each on the fresh and populated upgrade paths, twelve additive rollbacks and twelve restore checks. |
| `TURBO_FORCE=true pnpm check` | 0 | OpenAPI lint, generated client, six contract tests and 24 Worker HTTP tests passed. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54842 bash scripts/check-read-integration.sh` | 0 | Real guest and registered tokens verified scoped updates, concurrent retries, stale replay behavior, country field rejection and denial during deletion. |

Self-review covered caller identity spoofing, conflicting retries, Unicode controls and stale sessions. The database checks the verified subject, blocks updates while deleting, and locks the profile before applying a patch. A retry reads the latest profile. Receipts store only digests, and each fresh write is subject to the per-profile limit. English is the only locale in the current shipped server catalog. Production load and the P04 locale rollout remain unverified.
