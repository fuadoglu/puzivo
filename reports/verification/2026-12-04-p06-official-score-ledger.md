# P06 official score ledger verification, 2026-12-04

Revision `0b04b0a3700c4f1069381599567104516f20e591`. Tests used pinned disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 333 assertions on each migration path, seventeen additive rollback checks, schema comparisons, thirteen restore checks and seven ads accounting concurrency checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54849 bash scripts/check-read-integration.sh` | 0 | Existing Auth and PostgREST suites passed, including scoped official result polling and disabled UGC and ads. |

Fourteen new assertions covered accepting a pending result, duplicate correction requests, limits, audit preservation and account unlinking. The populated migration path backfilled one existing 612-point result and recovered it intact from a disposable backup. Early upgrade runs exposed a fixture asset visible to catalog assertions and a fixture nonce already used by a rejection test. The fixture now uses expired distribution rights and a unique digest. Replay validation and privileges for administrative corrections remain under their implementation tasks. [Ledger decisions](../../docs/adr/0015-p06-official-score-ledger.md).
