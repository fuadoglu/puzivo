BEGIN;

CREATE TABLE puzivo.control_center_grants (
  player_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  staff_role text CHECK (staff_role IN ('superadmin', 'content_manager', 'ad_manager', 'moderator', 'analyst')),
  PRIMARY KEY (player_id, staff_role)
);

CREATE TABLE puzivo.control_center_audit (
  event_number bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  operator_name name NOT NULL DEFAULT session_user,
  target_player_number bigint NOT NULL,
  staff_role text NOT NULL CHECK (staff_role IN ('superadmin', 'content_manager', 'ad_manager', 'moderator', 'analyst')),
  action text NOT NULL CHECK (action IN ('grant', 'revoke')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 240 AND reason ~ '[^[:space:]]' AND reason !~ '[[:cntrl:]]'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

ALTER TABLE puzivo.control_center_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.control_center_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.control_center_grants, puzivo.control_center_audit FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo.reject_control_center_audit_rewrite()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Control Center audit history is append-only' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER control_center_audit_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON puzivo.control_center_audit
FOR EACH STATEMENT EXECUTE FUNCTION puzivo.reject_control_center_audit_rewrite();

CREATE FUNCTION puzivo.set_control_center_role(target uuid, role_name text, enabled boolean, explanation text)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  player bigint;
BEGIN
  IF role_name IS NULL OR role_name NOT IN ('superadmin', 'content_manager', 'ad_manager', 'moderator', 'analyst')
     OR enabled IS NULL OR explanation IS NULL OR char_length(explanation) NOT BETWEEN 1 AND 240
     OR explanation !~ '[^[:space:]]' OR explanation ~ '[[:cntrl:]]'
  THEN RAISE EXCEPTION 'Invalid staff role change' USING ERRCODE = '22023'; END IF;

  SELECT p.player_number INTO player FROM puzivo.profiles AS p JOIN auth.users AS u ON u.id = p.id
    WHERE p.id = target AND (NOT enabled OR (p.access_state = 'active' AND NOT u.is_anonymous)) FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'Staff account is not eligible' USING ERRCODE = '22023'; END IF;

  IF enabled THEN
    INSERT INTO puzivo.control_center_grants VALUES (target, role_name) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM puzivo.control_center_grants WHERE player_id = target AND staff_role = role_name;
  END IF;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO puzivo.control_center_audit (target_player_number, staff_role, action, reason)
    VALUES (player, role_name, CASE WHEN enabled THEN 'grant' ELSE 'revoke' END, explanation);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION puzivo.set_control_center_role(uuid, text, boolean, text),
  puzivo.reject_control_center_audit_rewrite() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.control_center_read(view_name text, cursor_value text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  roles text[];
  items jsonb;
  next_cursor text;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL OR (claims ->> 'role') IS DISTINCT FROM 'authenticated'
    THEN RETURN '{"status":401}'::jsonb; END IF;
  IF (claims ->> 'aal') IS DISTINCT FROM 'aal2' OR (claims -> 'is_anonymous') IS DISTINCT FROM 'false'::jsonb
    THEN RETURN '{"status":403}'::jsonb; END IF;

  PERFORM 1 FROM puzivo.profiles AS p JOIN auth.users AS u ON u.id = p.id
    WHERE p.id = actor AND p.access_state = 'active' AND NOT u.is_anonymous FOR SHARE OF p;
  IF NOT FOUND THEN RETURN '{"status":403}'::jsonb; END IF;
  SELECT array_agg(g.staff_role ORDER BY g.staff_role COLLATE "C") INTO roles
    FROM puzivo.control_center_grants AS g WHERE g.player_id = actor;
  IF roles IS NULL THEN RETURN '{"status":403}'::jsonb; END IF;

  CASE view_name
    WHEN 'access' THEN
      IF cursor_value IS NOT NULL THEN RETURN '{"status":400}'::jsonb; END IF;
      RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('roles', roles));
    WHEN 'catalog' THEN
      IF NOT roles && ARRAY['superadmin','content_manager'] THEN RETURN '{"status":403}'::jsonb; END IF;
      IF cursor_value IS NOT NULL AND cursor_value !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        THEN RETURN '{"status":400}'::jsonb; END IF;
      SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id) FILTER (WHERE ordinal <= 25), '[]'::jsonb),
        CASE WHEN count(*) > 25 THEN (array_agg(r.id ORDER BY r.id))[25]::text END
      INTO items, next_cursor
      FROM (
        SELECT selected.*, row_number() OVER (ORDER BY id) AS ordinal
        FROM (SELECT DISTINCT ON (c.asset_id) c.asset_id AS id, c.version, c.state, c.credit
          FROM puzivo.catalog_revisions AS c WHERE cursor_value IS NULL OR c.asset_id > cursor_value::uuid
          ORDER BY c.asset_id, c.version DESC LIMIT 26) AS selected
      ) AS r;
    WHEN 'moderation' THEN
      IF NOT roles && ARRAY['superadmin','moderator'] THEN RETURN '{"status":403}'::jsonb; END IF;
      IF cursor_value IS NOT NULL AND cursor_value !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        THEN RETURN '{"status":400}'::jsonb; END IF;
      SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id) FILTER (WHERE ordinal <= 25), '[]'::jsonb),
        CASE WHEN count(*) > 25 THEN (array_agg(r.id ORDER BY r.id))[25]::text END
      INTO items, next_cursor
      FROM (
        SELECT m.id, m.target_type AS "targetType", m.target_id AS "targetId",
          CASE WHEN m.state IN ('resolved','dismissed') THEN 'resolved' ELSE 'open' END AS status,
          row_number() OVER (ORDER BY m.id) AS ordinal
        FROM puzivo.moderation_reports AS m WHERE cursor_value IS NULL OR m.id > cursor_value::uuid
        ORDER BY m.id LIMIT 26
      ) AS r;
    WHEN 'summary' THEN
      IF NOT roles && ARRAY['superadmin','analyst'] THEN RETURN '{"status":403}'::jsonb; END IF;
      IF cursor_value IS NOT NULL THEN RETURN '{"status":400}'::jsonb; END IF;
      RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object(
        'catalogRevisions', (SELECT count(*) FROM puzivo.catalog_revisions),
        'openReports', (SELECT count(*) FROM puzivo.moderation_reports WHERE state IN ('submitted','reviewing'))));
    WHEN 'audit' THEN
      IF NOT roles && ARRAY['superadmin'] THEN RETURN '{"status":403}'::jsonb; END IF;
      IF cursor_value IS NOT NULL AND (cursor_value !~ '^[1-9][0-9]{0,18}$' OR NOT pg_input_is_valid(cursor_value, 'bigint'))
        THEN RETURN '{"status":400}'::jsonb; END IF;
      SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.ordinal) FILTER (WHERE ordinal <= 25), '[]'::jsonb),
        CASE WHEN count(*) > 25 THEN (array_agg(r.id ORDER BY r.ordinal))[25] END
      INTO items, next_cursor
      FROM (
        SELECT a.event_number::text AS id, a.operator_name AS operator, a.target_player_number::text AS "playerNumber",
          a.staff_role AS role, a.action, a.reason, a.created_at AS "createdAt",
          row_number() OVER (ORDER BY a.event_number DESC) AS ordinal
        FROM puzivo.control_center_audit AS a WHERE cursor_value IS NULL OR a.event_number < cursor_value::bigint
        ORDER BY a.event_number DESC LIMIT 26
      ) AS r;
    ELSE RETURN '{"status":400}'::jsonb;
  END CASE;
  RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('items',
    (SELECT coalesce(jsonb_agg(item - 'ordinal' ORDER BY ordinality), '[]'::jsonb)
      FROM jsonb_array_elements(items) WITH ORDINALITY AS page(item, ordinality)), 'cursor', next_cursor));
END;
$$;

CREATE FUNCTION public.puzivo_control_center_read(view_name text, cursor_value text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.control_center_read(view_name, cursor_value);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.control_center_read(text, text), public.puzivo_control_center_read(text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.control_center_read(text, text), public.puzivo_control_center_read(text, text)
  TO authenticated;

COMMIT;
