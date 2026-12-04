# P06 moderation intake verification, 2026-12-04

Implementation revision `07b13d013d8beb41cb890c541a4719f063869902`. Local verification used Node 24.22.2 and pnpm 11.27.0 on macOS arm64, plus disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `bash scripts/check-database.sh identity` | 0 | 224 pgTAP assertions per fresh and populated upgrade. Eleven additive rollback rehearsals and fresh/upgrade schema comparison passed. |
| `TURBO_FORCE=true pnpm check` | 0 | OpenAPI lint, generated API client and 24 Worker HTTP tests passed alongside the portable workspace checks. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54841 bash scripts/check-read-integration.sh` | 0 | Real Supabase Auth and PostgREST verified concurrent report and block retries, denial of an outsider’s direct RPC, a filtered private roster, denied invite redemption and disabled UGC and ads. |

Authorization self-review identified that the privileged mutation runs as the table owner, so the catalog projection could resolve a draft asset. The fix applies catalog visibility explicitly and verifies denial for draft, expired and non-worldwide revisions. Direct app roles cannot read the queue. The new routes keep responses private, cap report bodies at 4 KiB and limit fresh attempts by account. Those bounds and targeted indexes constrain each write. Load, hosted costs, moderator review and data retention remain unverified. [Scope and decisions](../../docs/adr/0010-p06-moderation-intake.md).
