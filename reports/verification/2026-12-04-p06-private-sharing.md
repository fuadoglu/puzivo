# P06 standalone private sharing verification — 2026-12-04

Implementation revision `e5180f79b52ae66c7c200222d77bc93200c3cebd`. Verification used macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

## Database and access controls

- `bash scripts/check-database.sh identity` exited 0. Fresh and populated upgrade databases each passed 119 pgTAP assertions, including 36 new private sharing cases. Five additive rollback rehearsals passed. Final schema dumps matched and the existing identity, installation and catalog fixtures survived.
- The new pgTAP cases covered deny-by-default RLS, anonymous and service-role RPC denial, private schema and digest isolation, explicit consent, moderation and sanitization requirements, frozen puzzle data, owner-only status, invitation scope, blocked players, grant revocation, and an irreversible purge request.
- `bash scripts/check-blueprint.sh` exited 0 and exercised the SQL draft in a separate disposable database.

## Local Supabase HTTP

- `bash scripts/check-read-integration.sh` exited 0. Signed guest and registered accounts exercised all eight standalone routes. The disabled switch denied active sharing through both the Worker and direct PostgREST. Direct PostgREST also denied creation from another player's upload when the switch was on.
- Racing two eligible accounts for the last invitation use produced one grant and one 404, with one use recorded. A same-key invite issuance race returned one token and one 409. Retried redemption reused the existing grant without spending another use. Revoked or expired invitations denied redemption while existing grants remained playable. Revocation of a grant denied play and prevented redemption through another invitation.
- The HTTP fixture verified owner-only status, age eligibility and blocks, signed claims, quarantine, the loss of owner account access, deletion while sharing was off, and access denial after re-enabling. The runner used temporary signing material, loopback HTTP and synthetic accounts. No media files were uploaded.

## Workspace and release limits

- From a clean detached checkout, `pnpm install --frozen-lockfile`, `TURBO_FORCE=true pnpm check`, `pnpm build` and `pnpm test:browser` exited 0. Format, lint, typecheck, 13 foundation checks, 15 Worker tests, five generated-client tests, 10 engine tests, two first-play unit tests and five Chromium tests passed. The build included Expo iOS and Android exports. Native binaries and device launches remain blocked.
- `pnpm audit --audit-level high` exited 0 with the two existing moderate advisories.

Compared the committed OpenAPI paths, gate definitions, owner decisions and deployment configuration with the previous checkpoint. All non-sharing routes and the owner and deployment gates matched.

The standalone slice changes no UI. It owns authorization and frozen puzzle metadata. Hosted uploads, trusted moderation and audience integration, league publishing, signed delivery and purge execution remain gated. Owner deletion records a durable purge request and cuts off new authorization. Storage erasure and token TTL enforcement on an object store still need verification. Ads retain their existing gates.

Each private request uses one Auth check and one PostgREST RPC. The Worker caps JSON bodies at 2 KiB. Primary and uniqueness indexes cover puzzle, token digest, grant and receipt lookups. The lock scopes concurrent writes to one puzzle. Sustained load, hosted abuse quotas, receipt retention, restore and the full role matrix remain unverified. No hosted resources or dependencies were added.

Self-review checked direct-to-database API calls, scope errors, one-time token delivery and replay after revocation. The SQL rechecks eligibility after waiting for locks and before the first write. The initial TypeScript build flagged a response status typed as unknown. The DTO now returns the validated operation status. This was a self-review with no independent sign-off.
