BEGIN;

CREATE TABLE puzivo.profile_update_receipts (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  key_digest bytea CHECK (octet_length(key_digest) = 32),
  body_digest bytea NOT NULL CHECK (octet_length(body_digest) = 32),
  PRIMARY KEY (actor_id, key_digest)
);

CREATE TABLE puzivo.profile_update_limits (
  actor_id uuid PRIMARY KEY REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30)
);

ALTER TABLE puzivo.profile_update_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.profile_update_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.profile_update_receipts, puzivo.profile_update_limits FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.update_profile(patch jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  nickname_value text := patch ->> 'nickname';
  locale_value text;
  account puzivo.profiles%ROWTYPE;
  key_digest_value bytea;
  body_digest_value bytea;
  prior_digest bytea;
  window_value timestamptz;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL OR jsonb_typeof(claims -> 'is_anonymous') IS DISTINCT FROM 'boolean'
    THEN RETURN '{"status":401}'::jsonb; END IF;
  IF jsonb_typeof(patch) IS DISTINCT FROM 'object' OR octet_length(patch::text) > 1024
     OR patch = '{}'::jsonb OR patch - ARRAY['nickname','locale'] <> '{}'::jsonb
     OR request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF patch ? 'nickname' AND (
       jsonb_typeof(patch -> 'nickname') NOT IN ('string','null')
       OR char_length(nickname_value) NOT BETWEEN 1 AND 40
       OR nickname_value ~ U&'[[:cntrl:]]|^[[:space:]]|[[:space:]]$|[\202A-\202E\2066-\2069]'
     ) THEN RETURN '{"status":400}'::jsonb; END IF;
  IF patch ? 'locale' THEN
    IF jsonb_typeof(patch -> 'locale') IS DISTINCT FROM 'string' OR char_length(patch ->> 'locale') > 35
       OR patch ->> 'locale' !~ '^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$'
      THEN RETURN '{"status":400}'::jsonb; END IF;
    SELECT supported INTO locale_value FROM public.puzivo_bootstrap_public AS bootstrap
      CROSS JOIN LATERAL unnest(bootstrap."supportedLocales") AS supported
      WHERE lower(supported) = lower(patch ->> 'locale');
    IF NOT FOUND THEN RETURN '{"status":400}'::jsonb; END IF;
  END IF;

  PERFORM 1 FROM auth.users AS u WHERE id = actor AND to_jsonb(u) ->> 'deleted_at' IS NULL
    AND COALESCE((to_jsonb(u) ->> 'banned_until')::timestamptz, '-infinity') <= clock_timestamp() FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  SELECT * INTO account FROM puzivo.profiles WHERE id = actor AND access_state = 'active' FOR UPDATE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;

  key_digest_value := sha256(convert_to(request_key, 'UTF8'));
  body_digest_value := sha256(convert_to(patch::text, 'UTF8'));
  SELECT body_digest INTO prior_digest FROM puzivo.profile_update_receipts WHERE actor_id = actor AND key_digest = key_digest_value;
  IF FOUND AND prior_digest <> body_digest_value THEN RETURN '{"status":409}'::jsonb; END IF;
  IF prior_digest IS NULL THEN
    window_value := date_trunc('minute', clock_timestamp());
    INSERT INTO puzivo.profile_update_limits AS throttle (actor_id, window_start, attempts) VALUES (actor, window_value, 1)
      ON CONFLICT (actor_id) DO UPDATE SET
        window_start = greatest(throttle.window_start, excluded.window_start),
        attempts = CASE WHEN throttle.window_start < excluded.window_start THEN 1 ELSE throttle.attempts + 1 END
      WHERE throttle.window_start < excluded.window_start OR throttle.attempts < 30;
    IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;
    UPDATE puzivo.profiles SET nickname = CASE WHEN patch ? 'nickname' THEN nickname_value ELSE nickname END,
      locale = COALESCE(locale_value, locale) WHERE id = actor RETURNING * INTO account;
    INSERT INTO puzivo.profile_update_receipts VALUES (actor, key_digest_value, body_digest_value);
  END IF;

  RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object(
    'id', account.id, 'playerNumber', account.player_number::text, 'nickname', account.nickname,
    'locale', account.locale, 'rankingCountry', account.ranking_country,
    'accountType', CASE WHEN claims -> 'is_anonymous' = 'true'::jsonb THEN 'guest' ELSE 'registered' END));
END;
$$;

CREATE FUNCTION public.puzivo_update_profile(patch jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.update_profile(patch, request_key);
$$;

REVOKE ALL ON FUNCTION puzivo_rpc.update_profile(jsonb,text), public.puzivo_update_profile(jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.update_profile(jsonb,text), public.puzivo_update_profile(jsonb,text) TO authenticated;

COMMIT;
