# P06-002 versioned API verification, 2026-12-04

Revision `fdc8321128616076eff85b73db896adaec06e18d`. Tests used Node 24.22.2, pnpm 11.27.0 and pinned disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

| Command | Exit | Observed result |
| --- | --- | --- |
| `TURBO_FORCE=true pnpm check` | 0 | Redocly lint, generated Fetch client, eight contract tests and 25 Worker HTTP tests passed. Across all 71 operations, the audit verified credential requirements and standard error models. Each of the 31 JSON request bodies rejected an injected top-level field. |
| `PUZIVO_SMOKE_GATEWAY_PORT=54845 bash scripts/check-read-integration.sh` | 0 | Real Auth and PostgREST checks passed for implemented discovery, identity, sharing, membership, advertising and moderation operations. |

The review checked accidental public exposure, unscheduled client fields, inconsistent errors and browser access to retry timing. All 429 declarations now use the shared rate-limit shape. The generated client test correlated the JSON error with the actual Worker `X-Request-Id` and observed `Retry-After` for an allowed browser origin.

AT-API-002 covers the versioned contract and generated client. The implementation and security tasks cover runtime completeness of later operations. Hosted provider verification and G4 remain open. [Scope and acceptance](../../docs/adr/0012-p06-versioned-contract-verification.md).
