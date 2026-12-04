BEGIN;

CREATE TABLE puzivo.private_sharing_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false
);
INSERT INTO puzivo.private_sharing_settings DEFAULT VALUES;

CREATE TABLE puzivo.private_sharing_eligibility (
  player_id uuid PRIMARY KEY REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  eligible_until timestamptz NOT NULL
);

CREATE TABLE puzivo.private_sharing_blocks (
  blocker_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  blocked_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX private_sharing_blocks_blocked_idx ON puzivo.private_sharing_blocks (blocked_id);

-- The trusted upload pipeline owns this handoff. There is no client insert or approval path.
CREATE TABLE puzivo.private_uploads (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE RESTRICT,
  asset_version integer NOT NULL CHECK (asset_version > 0),
  state text NOT NULL DEFAULT 'quarantined' CHECK (state IN ('quarantined', 'approved', 'rejected', 'withdrawn')),
  upload_consented_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > upload_consented_at),
  sanitized_at timestamptz CHECK (sanitized_at >= upload_consented_at AND sanitized_at < expires_at),
  moderated_at timestamptz CHECK (moderated_at >= sanitized_at AND moderated_at < expires_at),
  CHECK (state <> 'approved' OR (sanitized_at IS NOT NULL AND moderated_at IS NOT NULL)),
  UNIQUE (id, owner_id, asset_version, expires_at)
);
CREATE INDEX private_uploads_owner_idx ON puzivo.private_uploads (owner_id);

CREATE TABLE puzivo.private_puzzles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  asset_version integer NOT NULL,
  grid text NOT NULL CHECK (grid IN ('2x3', '3x4', '4x6', '5x7', '6x9', '8x12')),
  seed bigint NOT NULL CHECK (seed BETWEEN 1 AND 4294967295),
  generator_version text NOT NULL DEFAULT 'xorshift32-fy-v1' CHECK (length(generator_version) BETWEEN 1 AND 48),
  ruleset_version text NOT NULL DEFAULT 'relax-v1' CHECK (length(ruleset_version) BETWEEN 1 AND 48),
  share_consented_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > share_consented_at),
  purge_requested_at timestamptz CHECK (purge_requested_at >= share_consented_at),
  FOREIGN KEY (upload_id, owner_id, asset_version, expires_at)
    REFERENCES puzivo.private_uploads(id, owner_id, asset_version, expires_at) ON DELETE RESTRICT
);
CREATE INDEX private_puzzles_owner_idx ON puzivo.private_puzzles (owner_id);
CREATE INDEX private_puzzles_purge_idx ON puzivo.private_puzzles (purge_requested_at) WHERE purge_requested_at IS NOT NULL;

CREATE TABLE puzivo.private_puzzle_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puzzle_id uuid NOT NULL REFERENCES puzivo.private_puzzles(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  expires_at timestamptz NOT NULL,
  max_uses integer NOT NULL CHECK (max_uses BETWEEN 1 AND 10000),
  uses integer NOT NULL DEFAULT 0 CHECK (uses BETWEEN 0 AND max_uses),
  revoked_at timestamptz,
  UNIQUE (puzzle_id, id)
);

CREATE TABLE puzivo.private_puzzle_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puzzle_id uuid NOT NULL,
  invite_id uuid NOT NULL,
  player_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  FOREIGN KEY (puzzle_id, invite_id) REFERENCES puzivo.private_puzzle_invites(puzzle_id, id) ON DELETE CASCADE,
  UNIQUE (puzzle_id, player_id)
);
CREATE INDEX private_puzzle_grants_player_idx ON puzivo.private_puzzle_grants (player_id);
CREATE INDEX private_puzzle_grants_invite_idx ON puzivo.private_puzzle_grants (puzzle_id, invite_id);

CREATE TABLE puzivo.private_sharing_receipts (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text,
  key_hash bytea CHECK (octet_length(key_hash) = 32),
  payload_hash bytea NOT NULL CHECK (octet_length(payload_hash) = 32),
  puzzle_id uuid NOT NULL REFERENCES puzivo.private_puzzles(id) ON DELETE CASCADE,
  PRIMARY KEY (actor_id, action, key_hash)
);
CREATE INDEX private_sharing_receipts_puzzle_idx ON puzivo.private_sharing_receipts (puzzle_id);

CREATE FUNCTION puzivo.protect_private_puzzle()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (to_jsonb(NEW) - 'purge_requested_at') IS DISTINCT FROM (to_jsonb(OLD) - 'purge_requested_at')
     OR (OLD.purge_requested_at IS NOT NULL AND NEW.purge_requested_at IS DISTINCT FROM OLD.purge_requested_at)
  THEN
    RAISE EXCEPTION 'Private puzzle configuration and revocation are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER private_puzzles_immutable BEFORE UPDATE ON puzivo.private_puzzles
FOR EACH ROW EXECUTE FUNCTION puzivo.protect_private_puzzle();
REVOKE ALL ON FUNCTION puzivo.protect_private_puzzle() FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE puzivo.private_sharing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_sharing_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_sharing_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_puzzle_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_puzzle_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_sharing_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.private_sharing_settings, puzivo.private_sharing_eligibility,
  puzivo.private_sharing_blocks, puzivo.private_uploads, puzivo.private_puzzles,
  puzivo.private_puzzle_invites, puzivo.private_puzzle_grants, puzivo.private_sharing_receipts
  FROM PUBLIC, anon, authenticated, service_role;

-- Only the transport wrapper is in PostgREST's exposed schema.
CREATE SCHEMA puzivo_rpc;
REVOKE ALL ON SCHEMA puzivo_rpc FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA puzivo_rpc TO authenticated;

CREATE FUNCTION puzivo_rpc.private_sharing(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  keys text[];
  mutating boolean;
  key_hash_value bytea;
  digest_value bytea;
  receipt puzivo.private_sharing_receipts%ROWTYPE;
  puzzle puzivo.private_puzzles%ROWTYPE;
  upload puzivo.private_uploads%ROWTYPE;
  invite puzivo.private_puzzle_invites%ROWTYPE;
  grant_row puzivo.private_puzzle_grants%ROWTYPE;
  target uuid;
  moment timestamptz;
  invite_expiry timestamptz;
  secret_token text;
  outcome integer;
  body jsonb;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL THEN RETURN '{"status":401}'::jsonb; END IF;
  CASE action_name
    WHEN 'create' THEN keys := ARRAY['assetId', 'grid', 'leagueId', 'shareConsent'];
    WHEN 'issue' THEN keys := ARRAY['id', 'expiresAt', 'maxUses'];
    WHEN 'redeem' THEN keys := ARRAY['tokenHash'];
    WHEN 'revoke_invite', 'revoke_grant' THEN keys := ARRAY['id', 'targetId'];
    WHEN 'delete', 'status', 'play' THEN keys := ARRAY['id'];
    ELSE RETURN '{"status":400}'::jsonb;
  END CASE;
  mutating := action_name NOT IN ('status', 'play');
  IF args IS NULL OR jsonb_typeof(args) <> 'object' OR octet_length(args::text) > 2048
     OR NOT (args ?& keys) OR args - keys <> '{}'::jsonb
     OR (mutating AND (request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'))
     OR (NOT mutating AND request_key IS NOT NULL)
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['id', 'assetId', 'targetId', 'leagueId']) AS k
       WHERE args ? k AND (k <> 'leagueId' OR args -> k <> 'null'::jsonb)
         AND COALESCE(args ->> k, '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     ) THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'create' AND
     (COALESCE(args ->> 'grid', '') NOT IN ('2x3', '3x4', '4x6', '5x7', '6x9', '8x12')
      OR args -> 'shareConsent' <> 'true'::jsonb)
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'redeem' AND COALESCE(args ->> 'tokenHash', '') !~ '^[0-9a-f]{64}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'issue' THEN
    IF jsonb_typeof(args -> 'maxUses') <> 'number'
       OR COALESCE(args ->> 'maxUses', '') !~ '^([1-9][0-9]{0,3}|10000)$'
       OR COALESCE(args ->> 'expiresAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
      THEN RETURN '{"status":400}'::jsonb; END IF;
    BEGIN
      invite_expiry := (args ->> 'expiresAt')::timestamptz;
    EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
      RETURN '{"status":400}'::jsonb;
    END;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active')
    THEN RETURN '{"status":404}'::jsonb; END IF;
  IF action_name IN ('create', 'play', 'issue', 'redeem') THEN
    IF NOT EXISTS (SELECT 1 FROM puzivo.private_sharing_settings WHERE singleton AND enabled FOR SHARE)
      THEN RETURN '{"status":503}'::jsonb; END IF;
    IF NOT EXISTS (SELECT 1 FROM puzivo.private_sharing_eligibility
      WHERE player_id = actor AND eligible_until > clock_timestamp() FOR SHARE)
      THEN RETURN '{"status":403}'::jsonb; END IF;
  END IF;

  IF mutating THEN
    key_hash_value := sha256(convert_to(request_key, 'UTF8'));
    digest_value := sha256(convert_to(args::text, 'UTF8'));
    PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || ':' || action_name || ':' || request_key, 0));
    SELECT r.* INTO receipt FROM puzivo.private_sharing_receipts AS r
      WHERE r.actor_id = actor AND r.action = action_name AND r.key_hash = key_hash_value;
    IF FOUND AND receipt.payload_hash <> digest_value THEN RETURN '{"status":409}'::jsonb; END IF;
  END IF;

  IF action_name = 'create' THEN
    IF args -> 'leagueId' <> 'null'::jsonb THEN RETURN '{"status":503}'::jsonb; END IF;
    SELECT u.* INTO upload FROM puzivo.private_uploads AS u
      WHERE u.id = (args ->> 'assetId')::uuid AND u.owner_id = actor FOR SHARE;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    moment := clock_timestamp();
    IF receipt.puzzle_id IS NULL THEN
      IF upload.state NOT IN ('quarantined', 'approved') OR upload.upload_consented_at > moment
         OR upload.expires_at <= moment THEN RETURN '{"status":409}'::jsonb; END IF;
    ELSE
      SELECT p.* INTO puzzle FROM puzivo.private_puzzles AS p WHERE p.id = receipt.puzzle_id AND p.owner_id = actor;
      IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    END IF;
  ELSE
    IF action_name = 'redeem' THEN
      SELECT i.puzzle_id INTO target FROM puzivo.private_puzzle_invites AS i
        WHERE i.token_hash = decode(args ->> 'tokenHash', 'hex');
    ELSE
      target := (args ->> 'id')::uuid;
    END IF;
    -- Mutations share a puzzle row lock. Take it before reading invitation or grant state.
    IF mutating THEN
      SELECT p.* INTO puzzle FROM puzivo.private_puzzles AS p WHERE p.id = target
        AND (action_name = 'redeem' OR p.owner_id = actor) FOR UPDATE;
    ELSE
      SELECT p.* INTO puzzle FROM puzivo.private_puzzles AS p WHERE p.id = target
        AND (action_name = 'play' OR p.owner_id = actor);
    END IF;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    SELECT u.* INTO upload FROM puzivo.private_uploads AS u WHERE u.id = puzzle.upload_id FOR SHARE;
    moment := clock_timestamp();
  END IF;

  IF action_name IN ('create', 'play', 'issue', 'redeem') AND NOT EXISTS (
    SELECT 1 FROM puzivo.private_sharing_eligibility WHERE player_id = actor AND eligible_until > moment
  ) THEN RETURN '{"status":403}'::jsonb; END IF;

  IF action_name IN ('play', 'issue', 'redeem') THEN
    IF puzzle.purge_requested_at IS NOT NULL OR puzzle.expires_at <= moment OR upload.state <> 'approved'
       OR upload.moderated_at > moment
       OR NOT EXISTS (
         SELECT 1 FROM puzivo.profiles AS p JOIN puzivo.private_sharing_eligibility AS e ON e.player_id = p.id
         WHERE p.id = puzzle.owner_id AND p.access_state = 'active' AND e.eligible_until > moment
       )
       OR EXISTS (
         SELECT 1 FROM puzivo.private_sharing_blocks AS b
         WHERE (b.blocker_id = puzzle.owner_id AND b.blocked_id = actor)
            OR (b.blocker_id = actor AND b.blocked_id = puzzle.owner_id)
       ) THEN RETURN '{"status":404}'::jsonb; END IF;
  END IF;

  CASE action_name
    WHEN 'create', 'status' THEN
      IF action_name = 'create' AND receipt.puzzle_id IS NULL THEN
        INSERT INTO puzivo.private_puzzles (upload_id, owner_id, asset_version, grid, seed, share_consented_at, expires_at)
        VALUES (upload.id, actor, upload.asset_version, args ->> 'grid',
          greatest(1, (('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint)), moment, upload.expires_at)
        ON CONFLICT (upload_id) DO NOTHING RETURNING * INTO puzzle;
        IF NOT FOUND THEN RETURN '{"status":409}'::jsonb; END IF;
      END IF;
      outcome := CASE WHEN action_name = 'create' THEN 202 ELSE 200 END;
      body := jsonb_build_object('id', puzzle.id, 'expiresAt', puzzle.expires_at, 'status',
        CASE WHEN puzzle.purge_requested_at IS NOT NULL OR upload.state = 'withdrawn' THEN 'revoked'
             WHEN puzzle.expires_at <= moment THEN 'expired'
             WHEN upload.state = 'rejected' THEN 'rejected'
             WHEN upload.state = 'approved' AND upload.moderated_at <= moment THEN 'ready'
             ELSE 'pending' END);
    WHEN 'play' THEN
      IF puzzle.owner_id <> actor AND NOT EXISTS (
        SELECT 1 FROM puzivo.private_puzzle_grants AS g WHERE g.puzzle_id = puzzle.id AND g.player_id = actor
          AND g.revoked_at IS NULL AND g.expires_at > moment
      ) THEN RETURN '{"status":404}'::jsonb; END IF;
      outcome := 200;
      body := jsonb_build_object('id', puzzle.id, 'leagueId', NULL, 'mediaId', upload.id, 'assetVersion', puzzle.asset_version,
        'grid', puzzle.grid, 'seed', puzzle.seed, 'generatorVersion', puzzle.generator_version,
        'rulesetVersion', puzzle.ruleset_version, 'expiresAt', puzzle.expires_at);
    WHEN 'issue' THEN
      -- A committed token is delivered once. The receipt retains no recoverable secret.
      IF receipt.puzzle_id IS NOT NULL THEN RETURN '{"status":409}'::jsonb; END IF;
      IF invite_expiry <= moment OR invite_expiry > puzzle.expires_at THEN RETURN '{"status":400}'::jsonb; END IF;
      secret_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      INSERT INTO puzivo.private_puzzle_invites (puzzle_id, token_hash, expires_at, max_uses)
      VALUES (puzzle.id, sha256(convert_to(secret_token, 'UTF8')), invite_expiry, (args ->> 'maxUses')::integer)
      RETURNING * INTO invite;
      outcome := 201;
      body := jsonb_build_object('id', invite.id, 'token', secret_token, 'expiresAt', invite.expires_at);
    WHEN 'redeem' THEN
      SELECT i.* INTO invite FROM puzivo.private_puzzle_invites AS i
        WHERE i.puzzle_id = puzzle.id AND i.token_hash = decode(args ->> 'tokenHash', 'hex');
      IF NOT FOUND OR invite.revoked_at IS NOT NULL OR invite.expires_at <= moment OR puzzle.owner_id = actor
        THEN RETURN '{"status":404}'::jsonb; END IF;
      SELECT g.* INTO grant_row FROM puzivo.private_puzzle_grants AS g
        WHERE g.puzzle_id = puzzle.id AND g.player_id = actor;
      IF FOUND THEN
        IF grant_row.revoked_at IS NOT NULL OR grant_row.expires_at <= moment THEN RETURN '{"status":404}'::jsonb; END IF;
      ELSE
        IF invite.uses = invite.max_uses THEN RETURN '{"status":404}'::jsonb; END IF;
        INSERT INTO puzivo.private_puzzle_grants (puzzle_id, invite_id, player_id, expires_at)
        VALUES (puzzle.id, invite.id, actor, puzzle.expires_at) RETURNING * INTO grant_row;
        UPDATE puzivo.private_puzzle_invites SET uses = uses + 1 WHERE id = invite.id;
      END IF;
      outcome := 200;
      body := jsonb_build_object('puzzleId', puzzle.id, 'grantId', grant_row.id, 'expiresAt', grant_row.expires_at);
    WHEN 'revoke_invite', 'revoke_grant' THEN
      target := (args ->> 'targetId')::uuid;
      IF action_name = 'revoke_invite' THEN
        UPDATE puzivo.private_puzzle_invites SET revoked_at = COALESCE(revoked_at, moment)
          WHERE id = target AND puzzle_id = puzzle.id;
      ELSE
        UPDATE puzivo.private_puzzle_grants SET revoked_at = COALESCE(revoked_at, moment)
          WHERE id = target AND puzzle_id = puzzle.id;
      END IF;
      IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
      outcome := 200;
      body := jsonb_build_object('id', target, 'status', 'revoked');
    WHEN 'delete' THEN
      UPDATE puzivo.private_puzzles SET purge_requested_at = COALESCE(purge_requested_at, moment) WHERE id = puzzle.id;
      outcome := 200;
      body := jsonb_build_object('id', puzzle.id, 'status', 'revoked');
  END CASE;
  IF mutating AND receipt.puzzle_id IS NULL THEN
    INSERT INTO puzivo.private_sharing_receipts (actor_id, action, key_hash, payload_hash, puzzle_id)
    VALUES (actor, action_name, key_hash_value, digest_value, puzzle.id);
  END IF;
  RETURN jsonb_build_object('status', outcome, 'body', body);
END;
$$;

CREATE FUNCTION public.puzivo_private_sharing(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.private_sharing(action_name, args, request_key);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.private_sharing(text, jsonb, text),
  public.puzivo_private_sharing(text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.private_sharing(text, jsonb, text),
  public.puzivo_private_sharing(text, jsonb, text) TO authenticated;

COMMIT;
