# P06 ad accounting verification, 2026-12-04

Revision `711638e309afa4515203669653b0486a1c1a4fca`. Tests used disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5. The accounting scenario uses synthetic fixtures and an isolated database.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 298 assertions per fresh and populated upgrade, fifteen additive rollbacks, twelve restore checks and seven real concurrency checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54847 bash scripts/check-read-integration.sh` | 0 | Existing signed handlers and the disabled UGC and advertising gates passed with the migration installed. |

Tests verified exact fractional CPM and CPC amounts, daily and lifetime caps, duplicate suppression, the decision expiry window, model-specific settlement evidence and immutable decisions and entries. Two separate database sessions overlapped at a real campaign lock. One reservation committed. The other exceeded the daily limit and rolled back its decision and all financial writes. Release restored both balances during shutdown.

The first concurrency attempt showed that creating `dblink` requires a superuser. The suite now uses the administrative role inside the disposable instance to install the test extension. A missing price in the concurrency fixture then triggered an insert error, which was corrected before rerunning. The migration never installs `dblink`. Eligibility, trusted provider events, automated expiry and reporting retain their own verification. [Accounting decisions](../../docs/adr/0013-p06-direct-ad-accounting.md).
