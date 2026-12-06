# P06 advertising foundation verification — 2026-12-04

Implementation revision `728688f29e3c0c9bfb8685911f14e1cf70e8e7bf`. Verification used macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

## Database verification

- `bash scripts/check-database.sh identity` exited 0. Fresh and populated upgrade databases each passed 186 pgTAP assertions, including 36 advertising cases. Nine additive rollback rehearsals passed. Schema dumps matched and existing identity, installation and catalog fixtures survived.
- Advertising cases covered RLS and function privileges, scope and MFA, exact BIGINT conversion, daily and lifetime budget bounds, immutable billing inputs at the API boundary, the ISO 4217 reference, unknown and overlapping country targets, draft-version conflicts, audit history and the disabled delivery flag.
- `bash scripts/check-blueprint.sh` exited 0 in a separate disposable database.

## Local Supabase HTTP

- `bash scripts/check-read-integration.sh` exited 0. It exercised all six advertising operations with real signed player and TOTP-verified staff sessions. A manager's AAL1 session was denied by both the Worker and the direct PostgREST RPC. An AAL2 manager assigned to another advertiser could neither list nor modify the campaign.
- Concurrent creation with one key produced one draft. Two edits with the same expected version produced one successful edit and one conflict. The maximum budget remained exactly `9223372036854775` minor units on the wire and `9223372036854775000` milli-minor units in PostgreSQL. Two concurrent pause requests produced one state change and one pause audit entry. Scoped pagination traversed 51 campaigns without duplicates.
- Disabled opportunities and decisions returned empty 204 responses, including with an active campaign fixture. Temporarily enabling the delivery flag in the disposable database returned 503 without issuing a permit. The fixture restored the flag, verified continued UGC disablement and used no production credentials or hosted services.

## Workspace and release limits

- In a clean detached checkout, `pnpm install --frozen-lockfile` and `TURBO_FORCE=true pnpm check` exited 0. Format, lint, typecheck, 13 foundation checks, five generated-client tests and 22 Worker HTTP tests passed. The added cases cover exact money strings, malformed writes, leaked response fields, admin CORS and discarded client geo. Generated-client assertions preserve the bodyless 204 contract and require private no-store headers.
- `pnpm build` and `pnpm test:browser` exited 0. Five Chromium tests passed and the build generated Expo exports. Native binary builds and device launches remain blocked.
- `pnpm audit --audit-level high` exited 0 with the two existing moderate advisories. The slice added no package dependencies.
- The release gate definitions, existing UGC migration, owner decisions, deployment configuration and lockfile matched the previous checkpoint.

This slice permits campaign drafts and emergency pause. Activation, approved creatives, authoritative gameplay eligibility, reservations, settlement, events, reports and network authorization retain their dependencies. The database caps cover arithmetic integrity for campaign drafts. Parallel delivery and billable-event enforcement still require the ledger transactions. No pricing or audience behavior was inferred from client hints.

The Worker uses a single Auth check and one scoped PostgREST request per accepted route. Campaign lists are capped at 50 returned items. Hosted traffic, quota costs, finance reconciliation, abuse controls and independent sign-off remain unverified.
