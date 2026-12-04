BEGIN;

CREATE TABLE puzivo.ad_creative_receipts (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  key_digest bytea CHECK (octet_length(key_digest) = 32),
  body_digest bytea NOT NULL CHECK (octet_length(body_digest) = 32),
  creative_id uuid NOT NULL REFERENCES puzivo.ad_creative_revisions(id) ON DELETE RESTRICT,
  PRIMARY KEY (actor_id, key_digest)
);
CREATE INDEX ad_creative_receipts_creative_idx ON puzivo.ad_creative_receipts (creative_id);

CREATE TABLE puzivo.ad_creative_audit (
  creative_id uuid PRIMARY KEY REFERENCES puzivo.ad_creative_revisions(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX ad_creative_audit_actor_idx ON puzivo.ad_creative_audit (actor_id);

CREATE TABLE puzivo.ad_creative_write_limits (
  actor_id uuid PRIMARY KEY REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30)
);

ALTER TABLE puzivo.ad_creative_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_creative_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_creative_write_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.ad_creative_receipts, puzivo.ad_creative_audit, puzivo.ad_creative_write_limits
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.ad_create_creative(campaign_key uuid, creative jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  fields constant text[] := ARRAY['mediaVariantId', 'locale', 'destinationUrl'];
  media uuid;
  locale_value text := creative ->> 'locale';
  destination text := creative ->> 'destinationUrl';
  click_host text;
  advertiser uuid;
  campaign_state text;
  key_hash bytea;
  payload_hash bytea;
  previous puzivo.ad_creative_receipts%ROWTYPE;
  created puzivo.ad_creative_revisions%ROWTYPE;
  revision_number integer;
  window_value timestamptz;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL THEN RETURN '{"status":401}'::jsonb; END IF;
  IF (claims ->> 'aal') IS DISTINCT FROM 'aal2' OR (claims -> 'is_anonymous') IS DISTINCT FROM 'false'::jsonb
     OR NOT EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active' FOR SHARE)
     OR NOT EXISTS (SELECT 1 FROM puzivo.ad_manager_grants WHERE player_id = actor)
    THEN RETURN '{"status":403}'::jsonb; END IF;
  IF campaign_key IS NULL OR jsonb_typeof(creative) IS DISTINCT FROM 'object' OR octet_length(creative::text) > 4096
     OR request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'
    THEN RETURN '{"status":400}'::jsonb; END IF;
  click_host := puzivo.ad_destination_host(destination);
  IF NOT (creative ?& fields) OR creative - fields <> '{}'::jsonb
     OR COALESCE(creative ->> 'mediaVariantId', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR jsonb_typeof(creative -> 'locale') IS DISTINCT FROM 'string'
     OR char_length(locale_value) > 35 OR locale_value !~ '^[a-z]{2,8}(-[A-Za-z0-9]{1,8})*$'
     OR jsonb_typeof(creative -> 'destinationUrl') NOT IN ('string', 'null')
     OR (destination IS NOT NULL AND (click_host IS NULL OR octet_length(destination) > 2048 OR destination ~ '[[:space:][:cntrl:]#\\]'))
    THEN RETURN '{"status":400}'::jsonb; END IF;

  SELECT c.advertiser_id INTO advertiser FROM puzivo.ad_campaigns AS c
    JOIN puzivo.ad_manager_grants AS g ON g.advertiser_id = c.advertiser_id
    WHERE c.id = campaign_key AND g.player_id = actor FOR SHARE OF g;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  media := (creative ->> 'mediaVariantId')::uuid;
  key_hash := sha256(convert_to(request_key, 'UTF8'));
  payload_hash := sha256(convert_to(campaign_key::text || ':' || creative::text, 'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended('ad-creative:' || actor::text, 0));
  SELECT * INTO previous FROM puzivo.ad_creative_receipts WHERE actor_id = actor AND key_digest = key_hash;
  IF FOUND THEN
    IF previous.body_digest <> payload_hash THEN RETURN '{"status":409}'::jsonb; END IF;
    SELECT * INTO STRICT created FROM puzivo.ad_creative_revisions WHERE id = previous.creative_id;
  ELSE
    window_value := date_trunc('minute', clock_timestamp());
    INSERT INTO puzivo.ad_creative_write_limits AS throttle (actor_id, window_start, attempts) VALUES (actor, window_value, 1)
      ON CONFLICT (actor_id) DO UPDATE SET
        window_start = greatest(throttle.window_start, excluded.window_start),
        attempts = CASE WHEN throttle.window_start < excluded.window_start THEN 1 ELSE throttle.attempts + 1 END
      WHERE throttle.window_start < excluded.window_start OR throttle.attempts < 30;
    IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;

    SELECT state INTO campaign_state FROM puzivo.ad_campaigns WHERE id = campaign_key AND advertiser_id = advertiser FOR UPDATE;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    IF campaign_state NOT IN ('draft','review') THEN RETURN '{"status":409}'::jsonb; END IF;
    PERFORM 1 FROM puzivo.ad_approved_media WHERE id = media AND advertiser_id = advertiser
      AND approved_at <= statement_timestamp() AND revoked_at IS NULL
      AND (rights_expires_at IS NULL OR rights_expires_at > statement_timestamp()) FOR SHARE;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    IF click_host IS NOT NULL THEN
      PERFORM 1 FROM puzivo.ad_destination_hosts WHERE advertiser_id = advertiser AND host = click_host
        AND approved_at <= statement_timestamp() AND revoked_at IS NULL FOR SHARE;
      IF NOT FOUND THEN RETURN '{"status":400}'::jsonb; END IF;
    END IF;
    SELECT COALESCE(max(revision), 0) INTO revision_number FROM puzivo.ad_creative_revisions
      WHERE campaign_id = campaign_key AND locale = locale_value;
    IF revision_number = 2147483647 THEN RETURN '{"status":409}'::jsonb; END IF;
    INSERT INTO puzivo.ad_creative_revisions (campaign_id, advertiser_id, media_variant_id, revision, locale, destination_url)
      VALUES (campaign_key, advertiser, media, revision_number + 1, locale_value, destination) RETURNING * INTO created;
    INSERT INTO puzivo.ad_creative_receipts VALUES (actor, key_hash, payload_hash, created.id);
    INSERT INTO puzivo.ad_creative_audit (creative_id, actor_id) VALUES (created.id, actor);
  END IF;
  RETURN jsonb_build_object('status', 201, 'body', jsonb_build_object('id', created.id, 'revision', created.revision));
END;
$$;

CREATE FUNCTION public.puzivo_ad_create_creative(campaign_key uuid, creative jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.ad_create_creative(campaign_key, creative, request_key);
$$;

REVOKE ALL ON FUNCTION puzivo_rpc.ad_create_creative(uuid,jsonb,text),public.puzivo_ad_create_creative(uuid,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.ad_create_creative(uuid,jsonb,text),public.puzivo_ad_create_creative(uuid,jsonb,text)
  TO authenticated;

COMMIT;
