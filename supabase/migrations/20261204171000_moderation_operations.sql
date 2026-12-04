BEGIN;

CREATE TABLE puzivo.moderation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('player', 'league', 'media', 'result', 'ad')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500 AND reason ~ '[^[:space:]]'),
  state text NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX moderation_reports_queue_idx ON puzivo.moderation_reports (created_at, id) WHERE state = 'submitted';
CREATE INDEX moderation_reports_target_idx ON puzivo.moderation_reports (target_type, target_id);
CREATE INDEX moderation_reports_reporter_idx ON puzivo.moderation_reports (reporter_id);

CREATE TABLE puzivo.moderation_receipts (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text CHECK (action IN ('report', 'block')),
  key_digest bytea CHECK (octet_length(key_digest) = 32),
  body_digest bytea NOT NULL CHECK (octet_length(body_digest) = 32),
  acknowledgement_id uuid NOT NULL,
  PRIMARY KEY (actor_id, action, key_digest)
);

CREATE TABLE puzivo.moderation_write_limits (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text CHECK (action IN ('report', 'block')),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30),
  PRIMARY KEY (actor_id, action)
);

ALTER TABLE puzivo.moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.moderation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.moderation_write_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.moderation_reports, puzivo.moderation_receipts, puzivo.moderation_write_limits
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.moderation_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  keys text[];
  topic text;
  target uuid;
  peer uuid;
  reason_text text;
  key_value bytea;
  body_value bytea;
  receipt puzivo.moderation_receipts%ROWTYPE;
  window_value timestamptz;
  max_attempts integer;
  visible_target boolean;
  acknowledgement uuid;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL OR jsonb_typeof(claims -> 'is_anonymous') IS DISTINCT FROM 'boolean'
    THEN RETURN '{"status":401}'::jsonb; END IF;
  CASE action_name
    WHEN 'report' THEN
      keys := ARRAY['targetType','targetId','reason'];
      topic := args ->> 'targetType';
      reason_text := args ->> 'reason';
      IF COALESCE(topic, '') NOT IN ('player','league','media','result','ad')
         OR jsonb_typeof(args -> 'reason') IS DISTINCT FROM 'string'
         OR char_length(reason_text) NOT BETWEEN 1 AND 500 OR reason_text !~ '[^[:space:]]'
         OR regexp_replace(reason_text, E'[\t\r\n]', '', 'g') ~ '[[:cntrl:]]'
        THEN RETURN '{"status":400}'::jsonb; END IF;
    WHEN 'block' THEN
      keys := ARRAY['targetId'];
      topic := 'player';
    ELSE RETURN '{"status":400}'::jsonb;
  END CASE;
  IF jsonb_typeof(args) IS DISTINCT FROM 'object' OR octet_length(args::text) > 4096
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF NOT (args ?& keys) OR args - keys <> '{}'::jsonb
     OR COALESCE(args ->> 'targetId', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;

  PERFORM 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active' FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  target := (args ->> 'targetId')::uuid;
  key_value := sha256(convert_to(request_key, 'UTF8'));
  body_value := sha256(convert_to(args::text, 'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended('moderation:' || actor::text || ':' || action_name, 0));
  SELECT r.* INTO receipt FROM puzivo.moderation_receipts AS r
    WHERE r.actor_id = actor AND r.action = action_name AND r.key_digest = key_value;
  IF FOUND THEN
    IF receipt.body_digest <> body_value THEN RETURN '{"status":409}'::jsonb; END IF;
    RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('id', receipt.acknowledgement_id, 'status', 'accepted'));
  END IF;

  window_value := date_trunc(CASE WHEN action_name = 'report' THEN 'hour' ELSE 'minute' END, clock_timestamp());
  max_attempts := CASE WHEN action_name = 'report' THEN 10 ELSE 30 END;
  INSERT INTO puzivo.moderation_write_limits AS throttle (actor_id, action, window_start, attempts)
    VALUES (actor, action_name, window_value, 1)
    ON CONFLICT (actor_id, action) DO UPDATE SET
      window_start = greatest(throttle.window_start, excluded.window_start),
      attempts = CASE WHEN throttle.window_start < excluded.window_start THEN 1 ELSE throttle.attempts + 1 END
    WHERE throttle.window_start < excluded.window_start OR throttle.attempts < max_attempts;
  IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;

  CASE topic
    WHEN 'player' THEN
      SELECT subject.player_id INTO peer FROM puzivo.league_members AS subject
      JOIN puzivo.league_members AS viewer ON viewer.league_id = subject.league_id
      JOIN puzivo.profiles AS p ON p.id = subject.player_id
      WHERE subject.id = target AND subject.state = 'active' AND p.access_state = 'active'
        AND viewer.player_id = actor AND viewer.state = 'active';
      visible_target := FOUND AND peer <> actor;
    WHEN 'league' THEN
      visible_target := EXISTS (SELECT 1 FROM puzivo.league_members WHERE league_id = target AND player_id = actor AND state = 'active');
    WHEN 'media' THEN
      -- This privileged function must apply the same visibility criteria as catalog RLS.
      visible_target := EXISTS (
        SELECT 1 FROM puzivo.catalog_revisions WHERE asset_id = target AND state = 'published' AND worldwide
          AND published_at <= statement_timestamp()
          AND (rights_expires_at IS NULL OR rights_expires_at > statement_timestamp())
        )
        OR EXISTS (
          SELECT 1 FROM puzivo.private_puzzles AS p WHERE p.upload_id = target AND
            (p.owner_id = actor OR EXISTS (
              SELECT 1 FROM puzivo.private_puzzle_grants AS g WHERE g.puzzle_id = p.id AND g.player_id = actor
            ))
        );
    WHEN 'result' THEN
      visible_target := EXISTS (
        SELECT 1 FROM puzivo.official_results AS r JOIN puzivo.official_sessions AS s ON s.id = r.session_id
        WHERE r.id = target AND s.player_id = actor
      );
    ELSE visible_target := false;
  END CASE;
  IF NOT visible_target THEN RETURN '{"status":404}'::jsonb; END IF;

  IF action_name = 'block' THEN
    INSERT INTO puzivo.private_sharing_blocks (blocker_id, blocked_id) VALUES (actor, peer) ON CONFLICT DO NOTHING;
    acknowledgement := target;
  ELSE
    INSERT INTO puzivo.moderation_reports (reporter_id, target_type, target_id, reason)
      VALUES (actor, topic, target, reason_text) RETURNING id INTO acknowledgement;
  END IF;
  INSERT INTO puzivo.moderation_receipts VALUES (actor, action_name, key_value, body_value, acknowledgement);
  RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('id', acknowledgement, 'status', 'accepted'));
END;
$$;

CREATE FUNCTION public.puzivo_moderation_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.moderation_action(action_name, args, request_key);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.moderation_action(text,jsonb,text), public.puzivo_moderation_action(text,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.moderation_action(text,jsonb,text), public.puzivo_moderation_action(text,jsonb,text)
  TO authenticated;

COMMIT;
