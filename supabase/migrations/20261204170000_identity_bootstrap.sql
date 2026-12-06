BEGIN;

CREATE TABLE puzivo.identity_bootstrap_receipts (
  profile_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  key_hash bytea CHECK (octet_length(key_hash) = 32),
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  PRIMARY KEY (profile_id, key_hash)
);

CREATE TABLE puzivo.identity_bootstrap_limits (
  actor_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30)
);

ALTER TABLE puzivo.identity_bootstrap_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.identity_bootstrap_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.identity_bootstrap_receipts, puzivo.identity_bootstrap_limits
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.identity_bootstrap(installation_id uuid, requested_locale text, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  account puzivo.profiles%ROWTYPE;
  installation_owner uuid;
  locale text;
  key_hash_value bytea;
  payload_hash bytea;
  previous_hash bytea;
  window_value timestamptz;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL OR jsonb_typeof(claims -> 'is_anonymous') IS DISTINCT FROM 'boolean'
    THEN RETURN '{"status":401}'::jsonb; END IF;
  IF installation_id IS NULL OR requested_locale IS NULL OR char_length(requested_locale) > 35
     OR requested_locale !~ '^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$'
     OR request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;

  -- The standalone PostgreSQL image has a minimal Auth schema. GoTrue adds
  -- these lifecycle fields on its supported live schema.
  PERFORM 1 FROM auth.users AS u WHERE id = actor AND to_jsonb(u) ->> 'deleted_at' IS NULL
    AND COALESCE((to_jsonb(u) ->> 'banned_until')::timestamptz, '-infinity') <= clock_timestamp() FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('bootstrap:actor:' || actor::text, 0));
  SELECT p.* INTO account FROM puzivo.profiles AS p WHERE p.id = actor FOR UPDATE;
  IF FOUND AND account.access_state <> 'active' THEN RETURN '{"status":404}'::jsonb; END IF;
  key_hash_value := sha256(convert_to(request_key, 'UTF8'));
  payload_hash := sha256(convert_to(installation_id::text || ':' || lower(requested_locale), 'UTF8'));
  SELECT r.request_hash INTO previous_hash FROM puzivo.identity_bootstrap_receipts AS r
    WHERE r.profile_id = actor AND r.key_hash = key_hash_value;
  IF previous_hash IS NOT NULL AND previous_hash <> payload_hash THEN RETURN '{"status":409}'::jsonb; END IF;

  IF previous_hash IS NULL THEN
    window_value := date_trunc('minute', clock_timestamp());
    INSERT INTO puzivo.identity_bootstrap_limits AS throttle (actor_id, window_start, attempts)
      VALUES (actor, window_value, 1)
      ON CONFLICT (actor_id) DO UPDATE SET
        window_start = greatest(throttle.window_start, excluded.window_start),
        attempts = CASE WHEN throttle.window_start < excluded.window_start THEN 1 ELSE throttle.attempts + 1 END
      WHERE throttle.window_start < excluded.window_start OR throttle.attempts < 30;
    IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('bootstrap:installation:' || installation_id::text, 0));
    SELECT i.profile_id INTO installation_owner FROM puzivo.installations AS i WHERE i.id = installation_id;
    IF installation_owner IS NOT NULL AND installation_owner <> actor THEN RETURN '{"status":409}'::jsonb; END IF;

    IF account.id IS NULL THEN
      SELECT supported INTO locale FROM public.puzivo_bootstrap_public AS bootstrap
      CROSS JOIN LATERAL unnest(bootstrap."supportedLocales") AS supported
      WHERE lower(supported) = lower(requested_locale)
        OR lower(supported) = split_part(lower(requested_locale), '-', 1)
      ORDER BY char_length(supported) DESC LIMIT 1;
      INSERT INTO puzivo.profiles (id, locale) VALUES (actor, COALESCE(locale, 'en')) RETURNING * INTO account;
    END IF;
    IF installation_owner IS NULL THEN
      INSERT INTO puzivo.installations (id, profile_id) VALUES (installation_id, actor);
    END IF;
    INSERT INTO puzivo.identity_bootstrap_receipts VALUES (actor, key_hash_value, payload_hash);
  END IF;

  RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object(
    'id', account.id, 'playerNumber', account.player_number::text, 'nickname', account.nickname,
    'locale', account.locale, 'rankingCountry', account.ranking_country,
    'accountType', CASE WHEN claims -> 'is_anonymous' = 'true'::jsonb THEN 'guest' ELSE 'registered' END));
END;
$$;

CREATE FUNCTION public.puzivo_identity_bootstrap(installation_id uuid, requested_locale text, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.identity_bootstrap(installation_id, requested_locale, request_key);
$$;

REVOKE ALL ON FUNCTION puzivo_rpc.identity_bootstrap(uuid, text, text),
  public.puzivo_identity_bootstrap(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.identity_bootstrap(uuid, text, text),
  public.puzivo_identity_bootstrap(uuid, text, text) TO authenticated;

COMMIT;
