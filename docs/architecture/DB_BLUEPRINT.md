# Database blueprint (not applied)
Postgres tables grouped by identity, content, competition, ads, operations. Diagram is relationship blueprint, SQL implementation must be migration-tested in P06. Internal UUID vs public BIGINT player number serialized as decimal string in JS (avoid precision loss). Money integer minor units with currency, no floats. Timestamps UTC, immutable asset/ruleset/challenge revision. 
```mermaid
erDiagram
  PROFILES ||--o{ INSTALLATIONS : owns
  PROFILES ||--o{ SESSIONS : starts
  MEDIA_ASSETS ||--o{ MEDIA_VARIANTS : derives
  MEDIA_VARIANTS ||--o{ PUZZLE_DEFINITIONS : freezes
  PUZZLE_DEFINITIONS ||--o{ CHALLENGES : used_by
  CHALLENGES ||--o{ SESSIONS : attempts
  SESSIONS ||--o| RESULTS : produces
  PROFILES ||--o{ LEAGUE_MEMBERS : joins
  LEAGUES ||--o{ LEAGUE_MEMBERS : contains
  LEAGUES ||--o{ INVITES : issues
  LEAGUES ||--o{ SEASONS : runs
  SEASONS ||--o{ LEAGUE_CHALLENGES : schedules
  ADVERTISERS ||--o{ CAMPAIGNS : orders
  CAMPAIGNS ||--o{ CREATIVES : displays
  CAMPAIGNS ||--o{ AD_DECISIONS : reserves
  AD_DECISIONS ||--o{ AD_EVENTS : records
  AD_DECISIONS ||--o{ BUDGET_LEDGER : accounts
```
Required invariants: unique auth user and player number; unique league membership; invite hash unique; immutable challenge version; one official attempt per challenge/player/scope; unique result/session; unique idempotency actor/action/key plus request digest; nonnegative campaign spent/reserved and spent+reserved<=budget; separate daily budget row; event unique by decision/type/id; append-only correction ledger. RLS enabled all user-facing tables, zero broad grants, restrictive service RPC, safe search_path, private schema for financial/internal tables. No raw user info in public leaderboard. Index foreign keys and active country/date, season rank keyset, jobs status/lease. Partition only after measured need.
See [access matrix](../security/ACCESS_MATRIX.md), [API baseline](../../contracts/openapi.json), [data spec](DATA_API.md). P06 must produce executable migrations, pgTAP, generated types, concurrency tests and rollback before schema gate.

## Executable-design draft
See [core schema draft](../../specs/database/core.sql). It is intentionally outside migrations; run only in an isolated scratch Postgres database, never production. Deny all client access until reviewed policies and role tests exist. The draft covers core integrity relationships, not complete release schema. P06 must convert to Supabase migrations, implement RPC authorization and transactional operations, pgTAP and migration tests. SQL has not been executed in this authoring environment.

The disposable check runs via `bash scripts/check-blueprint.sh` using the Supabase PostgreSQL 17.11 image already installed locally. It exercises deferred league ownership, scope-preserving asset references, private invite/grant integrity, budget and terminal ledger constraints, and deny-by-default grants and RLS. The draft bounds stored balances. P06 and P12 must implement atomic transactional updates and verify role-scoped writes and concurrent reservation, settlement and release before production.
