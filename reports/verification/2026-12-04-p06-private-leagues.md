# P06 private league verification — 2026-12-04

Implementation revision `a5107b334a879e968d8a177185201b1fd884177d`. Verification used macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5.

## Database verification

- `bash scripts/check-database.sh identity` exited 0. Fresh and populated upgrade databases each passed 150 pgTAP assertions, including 31 new league cases. All seven additive rollback rehearsals passed. Existing profiles, installations and catalog fixtures survived, and the final schema dumps matched.
- The league cases checked RLS, direct table and RPC privileges, private roster isolation, hashed and capped invitations, idempotency, role restrictions, the write limit, and rejection of duplicate or orphaned ownership. The deferred ownership constraint passed after a transfer left exactly one active owner.
- `bash scripts/check-blueprint.sh` exited 0 after exercising the separate SQL draft in a disposable database.

## Local Supabase HTTP

- `bash scripts/check-read-integration.sh` exited 0. It exercised all 12 league operations with signed guest and registered accounts. An outsider received an HTTP 404 from the Worker and a 404 denial in the direct PostgREST RPC response. The outsider's Worker request also returned 404 while a separate transaction held the target league's row lock.
- Two eligible players raced for the last invite use. One joined, the other received 404 and exactly one use was recorded. Replays, expiry, revocation, issuer demotion, voluntary leave and removal produced the expected membership outcomes. Owner transfer changed the actor roles and rejected further settings changes by the previous owner.
- The two cursor traversals covered 52 leagues and 53 roster entries without duplication. Roster entries used opaque membership IDs. Blocked players could neither use the affected invitations nor see the blocked counterpart in the roster.
- The fixture used synthetic records, loopback requests and temporary signing material. Hosted photo sharing was disabled before and after the league fixture. The existing private-puzzle integration also passed. The ads paths, release gates and deployment configuration matched the previous checkpoint.

## Workspace and release scope

- From a clean detached checkout, `pnpm install --frozen-lockfile` and `TURBO_FORCE=true pnpm check` exited 0. Format, lint, typecheck, 13 foundation checks, five generated-client tests and 18 Worker HTTP tests passed. Three Worker tests were added for the roster contract, malformed cursors and upstream roster responses, token hashing and PATCH preflight.
- `pnpm build` and `pnpm test:browser` exited 0. Five Chromium tests passed. The workspace build generated Expo exports. Native binary builds and device launches remain blocked.
- `pnpm audit --audit-level high` exited 0 with two existing moderate advisories. The slice added no package dependencies or hosted resources.

Each authenticated operation makes one Auth check and one PostgREST RPC. JSON input is capped at 2 KiB, lists return at most 50 entries, and the database uses indexed IDs, membership and token digests. The database limits writes to 60 attempts per active player in each UTC minute. Hosted load, receipt retention and abuse response remain unverified.

Self-review resolved a TypeScript route narrowing error and moved outsider membership checks ahead of league row locks. Hosted media, moderation, score submission, league seasons and standings, and physical owner-account cleanup remain gated. Physical deletion currently requires transfer or dissolution to satisfy the ownership foreign key. Independent review and native device tests remain open.
