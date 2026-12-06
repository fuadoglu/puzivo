# P06 creative draft API verification, 2026-12-04

Revision `5163718e6c4c29aaa4339fcc4d4216b798b05311`. Tests used Node 24.22.2, pnpm 11.27.0 and pinned disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 268 pgTAP assertions per fresh and populated upgrade, fourteen additive rollbacks, schema comparison and twelve restore checks. |
| `TURBO_FORCE=true pnpm check` | 0 | OpenAPI, generated client, portable checks and tests passed. The initial typecheck found an un-narrowed RPC status and the Worker now uses the validated expected status. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54844 bash scripts/check-read-integration.sh` | 0 | Concurrent same-key requests created one draft. Two authorized managers received separate consecutive revisions. Cross-tenant and revoked-role requests were denied, unsafe destinations were rejected and delivery stayed disabled. |

The draft endpoint records only references to approved media. The tests seed approval inside the disposable database. Storage provisioning, hosted media review, activation and click verification retain their dependencies and approvals. [Creative decisions](../../docs/adr/0011-p06-ad-creative-provenance.md).
