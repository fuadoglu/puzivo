# P06 ad creative schema verification, 2026-12-04

Revision `231b0d24f79f0408049e8d1deeafaccffd8bdd17`. The tests used synthetic fixtures on disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 258 assertions per fresh and populated upgrade database, thirteen additive rollbacks, schema comparison and twelve restore checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54843 bash scripts/check-read-integration.sh` | 0 | Signed TOTP campaign regressions and both disabled features passed alongside all existing HTTP integration suites. |

Nineteen SQL assertions cover cross-advertiser media and hosts, expiry, revocation, unapproved changes to media provenance, revision uniqueness, unsafe URL components and campaign state. The trigger locks media, campaign and host approvals required for a new revision. The hosted asset pipeline, creative HTTP operation and click authorization remain open. [Creative decisions](../../docs/adr/0011-p06-ad-creative-provenance.md).
