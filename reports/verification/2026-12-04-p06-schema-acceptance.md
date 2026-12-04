# P06-001 application schema verification, 2026-12-04

Revision `fcf46b0b595d76314054272641ca8002e8a2d8b4`. Tests used the pinned disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5 images.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 375 assertions per fresh and populated upgrade path, nineteen additive rollback rehearsals, schema comparisons, fourteen restore assertions and seven concurrent accounting checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54851 bash scripts/check-read-integration.sh` | 0 | Signed HTTP suites passed with all migrations installed. UGC and ad delivery stayed disabled. |

The final slice added private media variants and bounded processing leases. Tests verified object scope, portrait geometry, active leases, required outputs, retry exhaustion and purge recording. The RLS audit now checks every private media and sharing table. Privileged RPCs use fixed trusted search paths, and API roles lack direct data schema access.

AT-API-001 covers the schema and migration baseline across identity, content, competition, sharing, leagues, advertising and operations. P06-003 can proceed. Hosted processing, independent authorization and later release checks retain their requirements. [Media schema decisions](../../docs/adr/0017-p06-private-media-storage.md).
