BEGIN;

CREATE FUNCTION puzivo_rpc.league_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  keys text[];
  mutating boolean;
  key_digest bytea;
  payload_digest bytea;
  previous puzivo.league_requests%ROWTYPE;
  league puzivo.leagues%ROWTYPE;
  membership puzivo.league_members%ROWTYPE;
  target_member puzivo.league_members%ROWTYPE;
  invitation puzivo.league_invites%ROWTYPE;
  league_key uuid;
  after_id uuid;
  frame timestamptz;
  now_at timestamptz;
  expiration timestamptz;
  secret text;
  ack_id uuid;
  ack_status text;
  body jsonb;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL THEN RETURN '{"status":401}'::jsonb; END IF;
  CASE action_name
    WHEN 'list' THEN keys := ARRAY['after'];
    WHEN 'roster' THEN keys := ARRAY['id', 'after'];
    WHEN 'create' THEN keys := ARRAY['name', 'cadence', 'privacy'];
    WHEN 'update' THEN keys := ARRAY['id', 'changes'];
    WHEN 'role' THEN keys := ARRAY['id', 'memberId', 'role'];
    WHEN 'remove', 'transfer' THEN keys := ARRAY['id', 'memberId'];
    WHEN 'issue' THEN keys := ARRAY['id', 'expiresAt', 'maxUses'];
    WHEN 'redeem' THEN keys := ARRAY['tokenHash'];
    WHEN 'revoke' THEN keys := ARRAY['inviteId'];
    WHEN 'detail', 'leave' THEN keys := ARRAY['id'];
    ELSE RETURN '{"status":400}'::jsonb;
  END CASE;
  mutating := action_name NOT IN ('list', 'detail', 'roster');
  IF args IS NULL OR jsonb_typeof(args) <> 'object' OR octet_length(args::text) > 2048
     OR NOT (args ?& keys) OR args - keys <> '{}'::jsonb
     OR (mutating AND (request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'))
     OR (NOT mutating AND request_key IS NOT NULL)
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['id', 'memberId', 'inviteId', 'after']) AS k
       WHERE args ? k AND (k <> 'after' OR args -> k <> 'null'::jsonb)
         AND COALESCE(args ->> k, '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     ) THEN RETURN '{"status":400}'::jsonb; END IF;

  IF action_name = 'create' AND args -> 'privacy' <> '"private"'::jsonb
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'update' AND
     (jsonb_typeof(args -> 'changes') <> 'object' OR (args -> 'changes') - ARRAY['name','cadence'] <> '{}'::jsonb)
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name IN ('create', 'update') AND EXISTS (
    SELECT 1 FROM (SELECT CASE WHEN action_name = 'update' THEN args -> 'changes' ELSE args END AS settings) AS s
    WHERE (settings ? 'name' AND
      (jsonb_typeof(settings -> 'name') <> 'string' OR char_length(settings ->> 'name') NOT BETWEEN 1 AND 60
       OR settings ->> 'name' <> btrim(settings ->> 'name') OR settings ->> 'name' !~ '[^[:space:]]'
       OR settings ->> 'name' ~ '[[:cntrl:]]' OR settings ->> 'name' ~ U&'[\202A-\202E\2066-\2069]'))
      OR (settings ? 'cadence' AND COALESCE(settings ->> 'cadence', '') NOT IN ('weekly', 'monthly'))
  ) THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'role' AND COALESCE(args ->> 'role', '') NOT IN ('admin', 'member')
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'redeem' AND COALESCE(args ->> 'tokenHash', '') !~ '^[0-9a-f]{64}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF action_name = 'issue' THEN
    IF jsonb_typeof(args -> 'maxUses') <> 'number'
       OR COALESCE(args ->> 'maxUses', '') !~ '^([1-9][0-9]{0,3}|10000)$'
       OR COALESCE(args ->> 'expiresAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]\.[0-9]{3}Z$'
      THEN RETURN '{"status":400}'::jsonb; END IF;
    BEGIN
      expiration := (args ->> 'expiresAt')::timestamptz;
    EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
      RETURN '{"status":400}'::jsonb;
    END;
  END IF;

  PERFORM 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active' FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  IF action_name = 'list' THEN
    after_id := (args ->> 'after')::uuid;
    SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY page.id), '[]'::jsonb) INTO body FROM (
      SELECT l.id, l.name, l.cadence, m.role
      FROM puzivo.league_members AS m JOIN puzivo.leagues AS l ON l.id = m.league_id
      WHERE m.player_id = actor AND m.state = 'active' AND (after_id IS NULL OR m.league_id > after_id)
      ORDER BY m.league_id LIMIT 51
    ) AS page;
    RETURN jsonb_build_object('status', 200, 'body', body);
  END IF;

  IF mutating THEN
    frame := date_trunc('minute', clock_timestamp());
    INSERT INTO puzivo.league_write_limits AS r (actor_id, window_start, attempts)
    VALUES (actor, frame, 1)
    ON CONFLICT (actor_id) DO UPDATE SET
      window_start = greatest(r.window_start, excluded.window_start),
      attempts = CASE WHEN r.window_start < excluded.window_start THEN 1 ELSE r.attempts + 1 END
    WHERE r.window_start < excluded.window_start OR r.attempts < 60;
    IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;
    key_digest := sha256(convert_to(request_key, 'UTF8'));
    payload_digest := sha256(convert_to(args::text, 'UTF8'));
    -- The actor's rate row serializes receipts before any per-league lock is taken.
    SELECT r.* INTO previous FROM puzivo.league_requests AS r
      WHERE r.actor_id = actor AND r.action = action_name AND r.key_hash = key_digest;
    IF FOUND AND previous.payload_hash <> payload_digest THEN RETURN '{"status":409}'::jsonb; END IF;
  END IF;

  IF action_name = 'create' AND previous.league_id IS NULL THEN
    INSERT INTO puzivo.leagues (owner_id, name, cadence) VALUES (actor, args ->> 'name', args ->> 'cadence')
      RETURNING * INTO league;
    INSERT INTO puzivo.league_members (league_id, player_id, role) VALUES (league.id, actor, 'owner')
      RETURNING * INTO membership;
  ELSE
    CASE action_name
      WHEN 'create' THEN league_key := previous.league_id;
      WHEN 'redeem' THEN
        SELECT i.league_id INTO league_key FROM puzivo.league_invites AS i
          WHERE i.token_hash = decode(args ->> 'tokenHash', 'hex')
            AND i.revoked_at IS NULL AND i.expires_at > clock_timestamp();
      WHEN 'revoke' THEN
        SELECT i.league_id INTO league_key FROM puzivo.league_invites AS i WHERE i.id = (args ->> 'inviteId')::uuid;
      ELSE league_key := (args ->> 'id')::uuid;
    END CASE;
    -- Reject outsiders before touching the league row lock. Recheck membership after waiting.
    IF action_name <> 'redeem' AND NOT EXISTS (
      SELECT 1 FROM puzivo.league_members AS m WHERE m.league_id = league_key AND m.player_id = actor
        AND (m.state = 'active' OR (m.state = 'left' AND action_name = 'leave' AND previous.league_id IS NOT NULL))
    ) THEN RETURN '{"status":404}'::jsonb; END IF;
    IF mutating THEN
      SELECT l.* INTO league FROM puzivo.leagues AS l WHERE l.id = league_key FOR UPDATE;
    ELSE
      SELECT l.* INTO league FROM puzivo.leagues AS l WHERE l.id = league_key FOR SHARE;
    END IF;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    SELECT m.* INTO membership FROM puzivo.league_members AS m WHERE m.league_id = league.id AND m.player_id = actor;
    IF action_name <> 'redeem' AND membership.state IS DISTINCT FROM 'active'
       AND NOT (action_name = 'leave' AND membership.state IS NOT DISTINCT FROM 'left' AND previous.league_id IS NOT NULL)
      THEN RETURN '{"status":404}'::jsonb; END IF;
  END IF;

  IF action_name = 'roster' THEN
    after_id := (args ->> 'after')::uuid;
    SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY page."memberId"), '[]'::jsonb) INTO body FROM (
      SELECT m.id AS "memberId", p.player_number::text AS "playerNumber", p.nickname, m.role
      FROM puzivo.league_members AS m JOIN puzivo.profiles AS p ON p.id = m.player_id
      WHERE m.league_id = league.id AND m.state = 'active' AND p.access_state = 'active'
        AND (after_id IS NULL OR m.id > after_id)
        AND NOT EXISTS (SELECT 1 FROM puzivo.private_sharing_blocks AS b
          WHERE (b.blocker_id = actor AND b.blocked_id = m.player_id)
             OR (b.blocker_id = m.player_id AND b.blocked_id = actor))
      ORDER BY m.id LIMIT 51
    ) AS page;
    RETURN jsonb_build_object('status', 200, 'body', body);
  END IF;

  IF (action_name IN ('update', 'role') OR (action_name = 'transfer' AND previous.league_id IS NULL))
     AND membership.role <> 'owner' THEN RETURN '{"status":403}'::jsonb; END IF;
  IF action_name IN ('issue', 'revoke', 'remove') AND membership.role NOT IN ('owner', 'admin')
    THEN RETURN '{"status":403}'::jsonb; END IF;
  now_at := clock_timestamp();

  IF action_name = 'redeem' THEN
    SELECT i.* INTO invitation FROM puzivo.league_invites AS i
      WHERE i.league_id = league.id AND i.token_hash = decode(args ->> 'tokenHash', 'hex');
    IF NOT FOUND OR invitation.revoked_at IS NOT NULL OR invitation.expires_at <= now_at
       OR membership.state = 'removed'
       OR NOT EXISTS (
         SELECT 1 FROM puzivo.league_members AS m JOIN puzivo.profiles AS p ON p.id = m.player_id
         WHERE m.league_id = league.id AND m.player_id = invitation.issued_by
           AND m.state = 'active' AND m.role IN ('owner', 'admin') AND p.access_state = 'active'
       )
       OR EXISTS (
         SELECT 1 FROM puzivo.private_sharing_blocks AS b
         WHERE (b.blocker_id = actor AND b.blocked_id IN (league.owner_id, invitation.issued_by))
            OR (b.blocked_id = actor AND b.blocker_id IN (league.owner_id, invitation.issued_by))
       ) THEN RETURN '{"status":404}'::jsonb; END IF;
    IF membership.state IS DISTINCT FROM 'active' THEN
      IF previous.league_id IS NOT NULL OR invitation.uses >= invitation.max_uses OR EXISTS (
        SELECT 1 FROM puzivo.league_invite_admissions AS a WHERE a.invite_id = invitation.id AND a.player_id = actor
      ) THEN RETURN '{"status":404}'::jsonb; END IF;
      INSERT INTO puzivo.league_members (league_id, player_id) VALUES (league.id, actor)
        ON CONFLICT (league_id, player_id) DO UPDATE SET state = 'active' RETURNING * INTO membership;
      INSERT INTO puzivo.league_invite_admissions VALUES (league.id, invitation.id, actor);
      UPDATE puzivo.league_invites SET uses = uses + 1 WHERE id = invitation.id;
    END IF;
  ELSIF action_name = 'issue' THEN
    IF previous.league_id IS NOT NULL THEN RETURN '{"status":409}'::jsonb; END IF;
    IF expiration <= now_at THEN RETURN '{"status":400}'::jsonb; END IF;
    secret := 'pl1_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    INSERT INTO puzivo.league_invites (league_id, issued_by, token_hash, expires_at, max_uses)
    VALUES (league.id, actor, sha256(convert_to(secret, 'UTF8')), expiration, (args ->> 'maxUses')::integer)
    RETURNING * INTO invitation;
    body := jsonb_build_object('id', invitation.id, 'token', secret, 'expiresAt', invitation.expires_at);
  ELSIF action_name = 'revoke' THEN
    ack_id := (args ->> 'inviteId')::uuid;
    IF previous.league_id IS NULL THEN
      UPDATE puzivo.league_invites SET revoked_at = COALESCE(revoked_at, now_at)
        WHERE id = ack_id AND league_id = league.id;
      IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    END IF;
    ack_status := 'revoked';
  ELSIF action_name = 'update' AND previous.league_id IS NULL THEN
    UPDATE puzivo.leagues SET name = COALESCE(args -> 'changes' ->> 'name', name),
      cadence = COALESCE(args -> 'changes' ->> 'cadence', cadence) WHERE id = league.id RETURNING * INTO league;
  ELSIF action_name IN ('role', 'remove', 'transfer', 'leave') THEN
    ack_id := CASE WHEN action_name IN ('role', 'remove') THEN (args ->> 'memberId')::uuid ELSE league.id END;
    ack_status := CASE WHEN action_name IN ('remove', 'leave') THEN 'revoked' ELSE 'completed' END;
    IF previous.league_id IS NULL THEN
      IF action_name = 'leave' THEN
        IF membership.role = 'owner' THEN RETURN '{"status":409}'::jsonb; END IF;
        target_member := membership;
      ELSE
        SELECT m.* INTO target_member FROM puzivo.league_members AS m
          WHERE m.id = (args ->> 'memberId')::uuid AND m.league_id = league.id AND m.state = 'active';
        IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
        IF target_member.role = 'owner' OR (membership.role = 'admin' AND target_member.role <> 'member')
          THEN RETURN '{"status":403}'::jsonb; END IF;
        IF action_name IN ('role', 'transfer') THEN
          PERFORM 1 FROM puzivo.profiles WHERE id = target_member.player_id AND access_state = 'active' FOR SHARE;
          IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
        END IF;
      END IF;
      CASE action_name
        WHEN 'transfer' THEN
          UPDATE puzivo.league_members SET role = 'admin' WHERE id = membership.id;
          UPDATE puzivo.league_members SET role = 'owner' WHERE id = target_member.id;
          UPDATE puzivo.leagues SET owner_id = target_member.player_id WHERE id = league.id;
        WHEN 'role' THEN
          UPDATE puzivo.league_members SET role = args ->> 'role' WHERE id = target_member.id;
        ELSE
          UPDATE puzivo.league_members SET role = 'member',
            state = CASE WHEN action_name = 'leave' THEN 'left' ELSE 'removed' END WHERE id = target_member.id;
      END CASE;
      IF target_member.role = 'admin' AND (action_name IN ('remove','leave') OR
         (action_name = 'role' AND args ->> 'role' = 'member')) THEN
        UPDATE puzivo.league_invites SET revoked_at = now_at
          WHERE league_id = league.id AND issued_by = target_member.player_id AND revoked_at IS NULL;
      END IF;
    END IF;
  END IF;

  IF mutating AND previous.league_id IS NULL THEN
    INSERT INTO puzivo.league_requests VALUES (actor, action_name, key_digest, payload_digest, league.id);
  END IF;
  IF ack_id IS NOT NULL THEN
    body := jsonb_build_object('id', ack_id, 'status', ack_status);
  ELSIF body IS NULL THEN
    body := jsonb_build_object('id', league.id, 'name', league.name, 'cadence', league.cadence, 'role', membership.role);
  END IF;
  RETURN jsonb_build_object('status', 200, 'body', body);
END;
$$;

CREATE FUNCTION public.puzivo_league_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.league_action(action_name, args, request_key);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.league_action(text, jsonb, text),
  public.puzivo_league_action(text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.league_action(text, jsonb, text),
  public.puzivo_league_action(text, jsonb, text) TO authenticated;

COMMIT;
