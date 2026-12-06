# P06 identity bootstrap verification — 2026-12-04

Implementation revision `ecb7e13eafd0e3dc6c3f8e903d280cc44c72d266`. Environment was macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

- `bash scripts/check-database.sh identity` passed 202 pgTAP assertions on each of fresh and populated upgrade databases, including 16 identity-bootstrap cases. Ten additive rollbacks and final schema comparison passed. Existing identity, installation and catalog fixtures survived.
- `bash scripts/check-read-integration.sh` passed signed guest and registered setup. Two requests gave one subject the same immutable player number. The direct PostgREST RPC rejected a cross-player claim, and two subjects racing for one installation produced one winner. Reading or bootstrapping a deleting profile returned 404. The fixtures used disposable services and synthetic accounts.
- `TURBO_FORCE=true pnpm check` passed the workspace checks, OpenAPI lint, generated client, and 24 Worker HTTP tests. The two added HTTP checks cover verified subject binding, narrow response validation and rejection of submitted actor or ranking fields.

The first pgTAP run exposed lifecycle columns that exist after GoTrue starts and are absent in its standalone PostgreSQL image. The DB check accommodates both schemas and checks the lifecycle fields when present. Bootstrap never initiates Auth signup and keeps parsing, quota and grant checks at the database boundary. Offline and native account integration and the remaining P06 tasks have separate dependencies. Ads and hosted photo sharing retain their established gates.
