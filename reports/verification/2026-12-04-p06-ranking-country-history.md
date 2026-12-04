# P06 ranking-country history verification, 2026-12-04

Revision `9a6a10c2c25a82efcdc263394d5bb296fed796e7`. Tests used pinned disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 348 assertions per fresh and populated migration path, eighteen additive rollback rehearsals, schema comparisons, fourteen restore checks and seven accounting concurrency checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54850 bash scripts/check-read-integration.sh` | 0 | Existing signed HTTP suites passed, including bootstrap, scoped profile reads and ranking-country isolation from preference edits. |

Fifteen new assertions exercised known dataset membership, blocked direct clients, country and locale separation, duplicate suppression, the change interval after withdrawal, and erasure during account deletion. The upgrade and restore retained a valid preexisting country while preserving locale. Trusted country assignment, user review and public ranking remain under their implementation tasks. [Geography decisions](../../docs/adr/0016-p06-ranking-country-history.md).
