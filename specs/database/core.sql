-- PUZIVO relational integrity blueprint. NOT a production migration.
-- Run only in disposable PostgreSQL. No client grants; RLS denies by default.
BEGIN;
CREATE SCHEMA puzivo_blueprint;
SET LOCAL search_path TO puzivo_blueprint, pg_catalog;
CREATE TABLE profiles (
 id uuid PRIMARY KEY, player_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 nickname varchar(40), locale varchar(35) NOT NULL DEFAULT 'en',
 ranking_country char(2) CHECK (ranking_country ~ '^[A-Z]{2}$'),
 account_type text NOT NULL CHECK (account_type IN ('guest','registered')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE installations (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX installations_user_idx ON installations(user_id);
CREATE TABLE media_assets (
 id uuid PRIMARY KEY, owner_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
 scope text NOT NULL CHECK(scope IN ('catalog','private','ad')),
 state text NOT NULL CHECK(state IN ('quarantined','processing','ready','published','archived','failed','rejected')),
 license_ref text, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(scope <> 'private' OR owner_id IS NOT NULL OR state='archived'),
 CHECK(scope='private' OR state<>'published' OR license_ref IS NOT NULL),
 UNIQUE(id,scope)
);
CREATE TABLE media_variants (
 id uuid PRIMARY KEY, asset_id uuid NOT NULL,
 scope text NOT NULL,
 version int NOT NULL CHECK(version>0), storage_key text NOT NULL UNIQUE,
 sha256 char(64) NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 width int NOT NULL CHECK(width>0), height int NOT NULL CHECK(height>width),
 UNIQUE(asset_id,version), UNIQUE(id,scope),
 FOREIGN KEY(asset_id,scope) REFERENCES media_assets(id,scope) ON DELETE RESTRICT
);
CREATE TABLE puzzle_definitions (
 id uuid PRIMARY KEY, variant_id uuid NOT NULL, media_scope text NOT NULL,
 columns int NOT NULL, rows int NOT NULL, seed bigint NOT NULL CHECK(seed BETWEEN 1 AND 4294967295),
 generator_version text NOT NULL, ruleset_version text NOT NULL,
 CHECK((columns,rows) IN ((2,3),(3,4),(4,6),(5,7),(6,9),(8,12))),
 UNIQUE(variant_id,columns,rows,seed,generator_version,ruleset_version), UNIQUE(id,media_scope),
 FOREIGN KEY(variant_id,media_scope) REFERENCES media_variants(id,scope) ON DELETE RESTRICT
);
CREATE TABLE leagues (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
 owner_role text GENERATED ALWAYS AS ('owner'::text) STORED,
 name varchar(60) NOT NULL CHECK(length(trim(name))>0),
 cadence text NOT NULL CHECK(cadence IN ('weekly','monthly')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE league_members (
 league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','admin','member')),
 PRIMARY KEY(league_id,user_id), UNIQUE(league_id,user_id,role)
);
CREATE UNIQUE INDEX league_one_owner ON league_members(league_id) WHERE role='owner';
CREATE INDEX league_members_user_idx ON league_members(user_id);
ALTER TABLE leagues ADD CONSTRAINT league_owner_is_member
 FOREIGN KEY(id,owner_id,owner_role) REFERENCES league_members(league_id,user_id,role)
 DEFERRABLE INITIALLY DEFERRED;
-- An owner transfer demotes the old owner before promoting the new owner in the same transaction.
CREATE TABLE invites (
 id uuid PRIMARY KEY, league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
 token_hash char(64) NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL, max_uses int NOT NULL CHECK(max_uses>0),
 uses int NOT NULL DEFAULT 0 CHECK(uses>=0 AND uses<=max_uses), revoked_at timestamptz
);
CREATE TABLE seasons (
 id uuid PRIMARY KEY, league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 UNIQUE(league_id,starts_at)
);
CREATE TABLE challenges (
 id uuid PRIMARY KEY, puzzle_id uuid NOT NULL, media_scope text NOT NULL,
 season_id uuid REFERENCES seasons(id) ON DELETE RESTRICT,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 reference_ms bigint NOT NULL CHECK(reference_ms>0),
 scope text NOT NULL CHECK(scope IN ('official','private')),
 CHECK((scope='private')=(season_id IS NOT NULL)),
 CHECK(scope<>'official' OR media_scope='catalog'),
 FOREIGN KEY(puzzle_id,media_scope) REFERENCES puzzle_definitions(id,media_scope) ON DELETE RESTRICT
);
CREATE TABLE sessions (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
 challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE RESTRICT,
 nonce_hash char(64) NOT NULL UNIQUE CHECK(nonce_hash ~ '^[0-9a-f]{64}$'),
 started_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>started_at),
 ranking_country char(2) CHECK(ranking_country ~ '^[A-Z]{2}$'),
 state text NOT NULL CHECK(state IN ('issued','validating','accepted','review','rejected','expired')),
 UNIQUE(user_id,challenge_id)
);
CREATE TABLE results (
 id uuid PRIMARY KEY, session_id uuid NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE RESTRICT,
 elapsed_ms bigint NOT NULL CHECK(elapsed_ms>0), transposition_cost int NOT NULL CHECK(transposition_cost>=0),
 points int NOT NULL CHECK(points BETWEEN 0 AND 1000), replay_key text NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private_puzzles (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
 puzzle_id uuid NOT NULL, media_scope text GENERATED ALWAYS AS ('private'::text) STORED,
 league_id uuid REFERENCES leagues(id) ON DELETE RESTRICT,
 state text NOT NULL CHECK(state IN ('pending','ready','rejected','revoked','expired')),
 consented_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>consented_at),
 FOREIGN KEY(puzzle_id,media_scope) REFERENCES puzzle_definitions(id,media_scope) ON DELETE RESTRICT
);
CREATE TABLE private_puzzle_invites (
 id uuid PRIMARY KEY, puzzle_id uuid NOT NULL REFERENCES private_puzzles(id) ON DELETE CASCADE,
 token_hash char(64) NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL, max_uses int NOT NULL CHECK(max_uses>0),
 uses int NOT NULL DEFAULT 0 CHECK(uses>=0 AND uses<=max_uses), revoked_at timestamptz,
 UNIQUE(puzzle_id,id)
);
CREATE TABLE private_puzzle_grants (
 id uuid PRIMARY KEY, puzzle_id uuid NOT NULL, invite_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, revoked_at timestamptz,
 FOREIGN KEY(puzzle_id,invite_id) REFERENCES private_puzzle_invites(puzzle_id,id) ON DELETE CASCADE,
 UNIQUE(puzzle_id,user_id)
);
-- RPC checks moderation, ownership, asset scope, league access, revocation and expiry atomically.

CREATE TABLE advertisers (id uuid PRIMARY KEY,name text NOT NULL);
CREATE TABLE campaigns (
 id uuid PRIMARY KEY, advertiser_id uuid NOT NULL REFERENCES advertisers(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('draft','review','active','paused','ended')),
 currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 billing_model text NOT NULL CHECK(billing_model IN ('cpm','cpc','fixed')),
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 0 AND 9223372036854775),
 budget_milli_minor bigint NOT NULL CHECK(budget_milli_minor>=0),
 spent_milli_minor bigint NOT NULL DEFAULT 0 CHECK(spent_milli_minor>=0),
 reserved_milli_minor bigint NOT NULL DEFAULT 0 CHECK(reserved_milli_minor>=0),
 CHECK(spent_milli_minor<=budget_milli_minor-reserved_milli_minor),
 UNIQUE(id,currency,billing_model)
);
CREATE TABLE campaign_daily_budgets (
 campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
 day date NOT NULL,
 budget_milli_minor bigint NOT NULL CHECK(budget_milli_minor>=0),
 spent_milli_minor bigint NOT NULL DEFAULT 0 CHECK(spent_milli_minor>=0),
 reserved_milli_minor bigint NOT NULL DEFAULT 0 CHECK(reserved_milli_minor>=0),
 CHECK(spent_milli_minor<=budget_milli_minor-reserved_milli_minor),
 PRIMARY KEY(campaign_id,day)
);
CREATE TABLE campaign_countries (
 campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
 country char(2) NOT NULL CHECK(country ~ '^[A-Z]{2}$'), PRIMARY KEY(campaign_id,country)
);
CREATE INDEX campaign_geo_idx ON campaign_countries(country,campaign_id);
CREATE TABLE creatives (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
 media_variant_id uuid NOT NULL, media_scope text GENERATED ALWAYS AS ('ad'::text) STORED,
 destination_url text, revision int NOT NULL CHECK(revision>0), UNIQUE(campaign_id,id),
 FOREIGN KEY(media_variant_id,media_scope) REFERENCES media_variants(id,scope) ON DELETE RESTRICT
);
CREATE TABLE ad_decisions (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
 creative_id uuid NOT NULL, user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
 opportunity_id uuid NOT NULL UNIQUE, country char(2) NOT NULL CHECK(country ~ '^[A-Z]{2}$'),
 state text NOT NULL CHECK(state IN ('reserved','settled','released')),
 currency char(3) NOT NULL,
 billing_model text NOT NULL CHECK(billing_model IN ('cpm','cpc')),
 reserved_milli_minor bigint NOT NULL CHECK(reserved_milli_minor>=0),
 budget_day date NOT NULL, reserved_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>reserved_at),
 CHECK(budget_day=(reserved_at AT TIME ZONE 'UTC')::date),
 UNIQUE(id,reserved_milli_minor),
 FOREIGN KEY(campaign_id,creative_id) REFERENCES creatives(campaign_id,id),
 FOREIGN KEY(campaign_id,currency,billing_model) REFERENCES campaigns(id,currency,billing_model),
 FOREIGN KEY(campaign_id,budget_day) REFERENCES campaign_daily_budgets(campaign_id,day)
);
CREATE TABLE ad_events (
 id uuid PRIMARY KEY, decision_id uuid NOT NULL REFERENCES ad_decisions(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK(event_type IN ('served','viewable','click','sponsor_complete')),
 recorded_at timestamptz NOT NULL DEFAULT now(), UNIQUE(decision_id,event_type)
);
CREATE TABLE budget_ledger (
 id uuid PRIMARY KEY, decision_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('reserve','settle','release')),
 amount_milli_minor bigint NOT NULL CHECK(amount_milli_minor>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(decision_id,amount_milli_minor) REFERENCES ad_decisions(id,reserved_milli_minor) ON DELETE RESTRICT,
 UNIQUE(decision_id,event_type)
);
CREATE UNIQUE INDEX ledger_one_terminal ON budget_ledger(decision_id) WHERE event_type IN ('settle','release');
CREATE TABLE idempotency (
 actor_id uuid NOT NULL, operation text NOT NULL, key text NOT NULL, body_hash char(64) NOT NULL,
 response_digest char(64), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,operation,key)
);
CREATE TABLE audit_log (
 id uuid PRIMARY KEY, actor_id uuid, action text NOT NULL, target_id uuid,
 reason text, recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Explicitly deny unspecified access; actual role policies/RPC grants belong to reviewed migrations.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='puzivo_blueprint' LOOP
 EXECUTE format('ALTER TABLE puzivo_blueprint.%I ENABLE ROW LEVEL SECURITY',t.tablename);
 EXECUTE format('REVOKE ALL ON TABLE puzivo_blueprint.%I FROM PUBLIC',t.tablename);
 END LOOP;
END $$;
REVOKE ALL ON SCHEMA puzivo_blueprint FROM PUBLIC;
COMMIT;
-- Remaining: country/locale registry, native ad opportunities and frequency cap, adjustments ledger,
-- account deletion/export jobs, moderation, score ledger, deletion tombstones, RLS policies,
-- auth FK, immutable triggers, transactional RPCs and concurrency tests.
-- Reserve, settle and release still require RPC row locks, budget changes, decision transitions and
-- ledger writes in one transaction. These constraints alone do not synchronize campaign counters.
