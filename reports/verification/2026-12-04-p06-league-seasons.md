# P06 private league seasons verification, 2026-12-04

Revision `5edb1adeae1f89d879133be941c6c58f5462b631`. Tests used disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 319 assertions per fresh and populated upgrade, sixteen additive rollback checks, schema comparison, twelve restore checks and seven accounting race checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54848 bash scripts/check-read-integration.sh` | 0 | Real signed Supabase regression suites passed, including existing private league operations and disabled UGC and ads. |

The new tests verify UTC boundaries under a non-UTC database session, overlap after a cadence change, rights valid through a challenge window, immutable published reference metrics, and cross-league standings rejection. The deletion fixture removes the historical roster link and retains the anonymous total. Season scheduling endpoints, score calculation and member-facing reads remain unverified. [Season decisions](../../docs/adr/0014-p06-private-league-seasons.md).
