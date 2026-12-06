# Control Center role verification

P13-001 and AT-ADMIN-001 passed on implementation commit `e4e25da57ef8d174b09b2de20d8d84f672154ba3`. Tested with pinned Node and pnpm on macOS arm64 and with disposable Supabase 17.11, Auth 2.197.0 and PostgREST 16.5. No owner project was used.

- `bash scripts/check-read-integration.sh` exited 0. Five real TOTP sessions verified the expected capability matrix across the five staff routes. AAL1 sessions, guests and unassigned accounts were denied. Direct PostgREST tested denied cross-role and service access. Assertions covered allowed payloads, pagination, strict query input, exact admin CORS, rerun-safe provisioning and live revocation with the same session.
- `bash scripts/check-database.sh identity` exited 0. The new role and audit suite passed eleven assertions on fresh and populated upgrade paths. Existing migration rollback, restore, grants, ranked, ad accounting and sharing tests passed. The PostgreSQL-only harness initializes the Auth account-type column as a fixture. The HTTP test uses the genuine migrated Auth schema.
- `TURBO_FORCE=true pnpm check` exited 0. Foundation, API schema and generation, lint, typecheck and workspace tests passed.

Self-review considered client-controlled claims, direct PostgREST, advertiser scope confusion, row-lock races, snapshot changes, raw private objects and audit immutability. The staff routes use verified registered identity and live database grants. The operator path serializes changes per profile, and the audit history rejects updates, deletes and truncation. The first staff reads have bounded pages. Aggregate table-scan costs require G6 evidence before operating at scale. Full Control Center UI, accessibility and localized copy belong to P13-002. No independent review was claimed.

[Role design](../../docs/adr/0019-control-center-roles.md) · [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa).
