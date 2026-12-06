BEGIN;

-- Only the curated staging operator can attach an object receipt. Players,
-- staff API sessions and the Supabase service role cannot stage media.
CREATE TABLE puzivo.catalog_publication_receipts (
  asset_id uuid NOT NULL,
  version integer NOT NULL,
  source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  thumbnail_sha256 text NOT NULL CHECK (thumbnail_sha256 ~ '^[a-f0-9]{64}$'),
  reviewer text NOT NULL CHECK (length(btrim(reviewer)) BETWEEN 1 AND 120 AND reviewer !~ '[[:cntrl:]]'),
  reviewed_at timestamptz NOT NULL,
  countries text[] NOT NULL CHECK (cardinality(countries) <= 249 AND array_position(countries, NULL) IS NULL),
  PRIMARY KEY (asset_id, version),
  FOREIGN KEY (asset_id, version) REFERENCES puzivo.catalog_revisions ON DELETE RESTRICT
);

ALTER TABLE puzivo.catalog_revisions ADD COLUMN archived_at timestamptz;
ALTER TABLE puzivo.catalog_publication_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.catalog_publication_receipts FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE puzivo.catalog_publication_events (
  actor_number bigint NOT NULL,
  idempotency_key text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9._~-]{1,128}$'),
  action text NOT NULL CHECK (action IN ('publish', 'archive')),
  asset_id uuid NOT NULL,
  version integer NOT NULL,
  requested_at timestamptz,
  changed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (actor_number, idempotency_key),
  FOREIGN KEY (asset_id, version) REFERENCES puzivo.catalog_revisions ON DELETE RESTRICT
);
ALTER TABLE puzivo.catalog_publication_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.catalog_publication_events FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER catalog_publication_events_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON puzivo.catalog_publication_events
FOR EACH STATEMENT EXECUTE FUNCTION puzivo.reject_control_center_audit_rewrite();
CREATE TRIGGER catalog_publication_receipts_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON puzivo.catalog_publication_receipts
FOR EACH STATEMENT EXECUTE FUNCTION puzivo.reject_control_center_audit_rewrite();

CREATE FUNCTION puzivo.stage_catalog_revision(
  target uuid, revision integer, master_hash text, thumbnail_hash text, source_hash text,
  source_url text, license_label text, credit_line text, reviewer_name text,
  reviewed timestamptz, rights_end timestamptz, eligible_countries text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  codes text[];
BEGIN
  IF reviewed IS NULL OR NOT isfinite(reviewed) OR reviewed > statement_timestamp()
    OR (rights_end IS NOT NULL AND (NOT isfinite(rights_end) OR rights_end <= statement_timestamp()))
    OR eligible_countries IS NULL OR cardinality(eligible_countries) > 249
    OR array_position(eligible_countries, NULL) IS NOT NULL
  THEN RAISE EXCEPTION 'Invalid curated rights or country eligibility' USING ERRCODE = '22023'; END IF;

  SELECT coalesce(array_agg(DISTINCT code ORDER BY code), ARRAY[]::text[]) INTO codes
  FROM unnest(eligible_countries) AS country(code);
  IF EXISTS (
    SELECT FROM unnest(codes) AS country(code)
    WHERE NOT EXISTS (
      SELECT FROM puzivo.geo_countries AS g JOIN puzivo.client_config AS c USING (geo_version)
      WHERE g.code = country.code
    )
  ) THEN RAISE EXCEPTION 'Unknown catalog country' USING ERRCODE = '22023'; END IF;

  INSERT INTO puzivo.catalog_revisions
    (asset_id, version, sha256, width, height, source_url, license_key, credit, worldwide, rights_expires_at)
    VALUES (target, revision, master_hash, 1080, 1620, source_url, license_label, credit_line,
      cardinality(codes) = 0, rights_end)
    ON CONFLICT (asset_id, version) DO NOTHING;

  PERFORM 1 FROM puzivo.catalog_revisions AS r
  WHERE r.asset_id = target AND r.version = revision AND r.sha256 = master_hash
    AND r.source_url = stage_catalog_revision.source_url AND r.license_key = license_label
    AND r.credit = credit_line AND r.worldwide = (cardinality(codes) = 0)
    AND r.rights_expires_at IS NOT DISTINCT FROM rights_end AND r.width = 1080 AND r.height = 1620
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conflicting catalog revision' USING ERRCODE = '23514'; END IF;

  INSERT INTO puzivo.catalog_publication_receipts
    VALUES (target, revision, source_hash, thumbnail_hash, reviewer_name, reviewed, codes)
    ON CONFLICT (asset_id, version) DO NOTHING;
  IF NOT EXISTS (
    SELECT FROM puzivo.catalog_publication_receipts AS r
    WHERE r.asset_id = target AND r.version = revision AND r.source_sha256 = source_hash
      AND r.thumbnail_sha256 = thumbnail_hash AND r.reviewer = reviewer_name
      AND r.reviewed_at = reviewed AND r.countries = codes
  ) THEN RAISE EXCEPTION 'Conflicting catalog object receipt' USING ERRCODE = '23514'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION puzivo.stage_catalog_revision(uuid, integer, text, text, text, text, text, text, text,
  timestamptz, timestamptz, text[]) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.catalog_publication_command(
  operation text, target uuid, revision integer, starts_at timestamptz, request_key text
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN pg_input_is_valid(claims ->> 'sub', 'uuid') THEN (claims ->> 'sub')::uuid END;
  player bigint;
  prior puzivo.catalog_publication_events%ROWTYPE;
  asset puzivo.catalog_revisions%ROWTYPE;
  now_at timestamptz := statement_timestamp();
  activation timestamptz := coalesce(starts_at, now_at);
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL OR (claims ->> 'role') IS DISTINCT FROM 'authenticated' THEN RETURN 401; END IF;
  IF (claims ->> 'aal') IS DISTINCT FROM 'aal2' OR (claims -> 'is_anonymous') IS DISTINCT FROM 'false'::jsonb
  THEN RETURN 403; END IF;
  SELECT p.player_number INTO player FROM puzivo.profiles AS p JOIN auth.users AS u ON u.id = p.id
    WHERE p.id = actor AND p.access_state = 'active' AND NOT u.is_anonymous FOR SHARE OF p;
  IF NOT FOUND OR NOT EXISTS (
    SELECT FROM puzivo.control_center_grants
    WHERE player_id = actor AND staff_role IN ('superadmin', 'content_manager')
  ) THEN RETURN 403; END IF;

  IF operation IS NULL OR operation NOT IN ('publish', 'archive') OR target IS NULL
    OR revision IS NULL OR revision < 1 OR request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'
    OR (starts_at IS NOT NULL AND (operation = 'archive' OR NOT isfinite(starts_at)))
  THEN RETURN 400; END IF;

  -- Lock the request independently of the asset so the same key cannot mutate two assets.
  PERFORM pg_advisory_xact_lock(hashtextextended('catalog-command:' || player || ':' || request_key, 0));
  SELECT * INTO prior FROM puzivo.catalog_publication_events
    WHERE actor_number = player AND idempotency_key = request_key;
  IF FOUND THEN
    IF ROW(prior.action, prior.asset_id, prior.version, prior.requested_at)
      IS NOT DISTINCT FROM ROW(operation, target, revision, starts_at) THEN RETURN 200; END IF;
    RETURN 409;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('catalog-asset:' || target, 0));
  SELECT * INTO asset FROM puzivo.catalog_revisions AS r
    WHERE r.asset_id = target AND r.version = revision FOR UPDATE;
  IF NOT FOUND THEN RETURN 404; END IF;

  IF operation = 'publish' THEN
    IF activation < now_at OR activation > now_at + interval '365 days' THEN RETURN 400; END IF;
    IF asset.state <> 'draft' OR asset.rights_expires_at <= activation
      OR NOT EXISTS (SELECT FROM puzivo.catalog_publication_receipts AS r
        WHERE r.asset_id = target AND r.version = revision)
      OR EXISTS (SELECT FROM puzivo.catalog_revisions AS r
        WHERE r.asset_id = target AND r.state = 'published')
    THEN RETURN 409; END IF;
    UPDATE puzivo.catalog_revisions SET state = 'published', published_at = activation
      WHERE asset_id = target AND version = revision;
  ELSE
    IF asset.state <> 'published' THEN RETURN 409; END IF;
    UPDATE puzivo.catalog_revisions SET state = 'archived', archived_at = now_at
      WHERE asset_id = target AND version = revision;
  END IF;

  INSERT INTO puzivo.catalog_publication_events
    (actor_number, idempotency_key, action, asset_id, version, requested_at)
    VALUES (player, request_key, operation, target, revision, starts_at);
  RETURN 200;
END;
$$;

CREATE FUNCTION public.puzivo_catalog_publication_command(
  operation text, target uuid, revision integer, starts_at timestamptz, request_key text
) RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.catalog_publication_command(operation, target, revision, starts_at, request_key);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.catalog_publication_command(text, uuid, integer, timestamptz, text),
  public.puzivo_catalog_publication_command(text, uuid, integer, timestamptz, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.catalog_publication_command(text, uuid, integer, timestamptz, text),
  public.puzivo_catalog_publication_command(text, uuid, integer, timestamptz, text) TO authenticated;

-- The manifest contains public metadata. Country enforcement on media bytes happens at
-- the edge before reading the private origin, even if a caller queries this RPC directly.
CREATE FUNCTION puzivo_rpc.catalog_manifest(country text, after_id uuid)
RETURNS TABLE (id uuid, version integer, sha256 text, width integer, height integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.asset_id, r.version, r.sha256, r.width, r.height FROM puzivo.catalog_revisions AS r
  LEFT JOIN puzivo.catalog_publication_receipts AS receipt USING (asset_id, version)
  WHERE r.state = 'published' AND r.published_at <= statement_timestamp()
    AND (r.rights_expires_at IS NULL OR r.rights_expires_at > statement_timestamp())
    AND (after_id IS NULL OR r.asset_id > after_id)
    AND (r.worldwide OR country = ANY(receipt.countries))
  ORDER BY r.asset_id LIMIT 51;
$$;

CREATE FUNCTION puzivo_rpc.catalog_object_allowed(target uuid, revision integer, hash text, country text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT FROM puzivo.catalog_revisions AS r
    JOIN puzivo.catalog_publication_receipts AS receipt USING (asset_id, version)
    WHERE r.asset_id = target AND r.version = revision
      AND hash IN (r.sha256, receipt.thumbnail_sha256)
      AND r.published_at <= statement_timestamp()
      AND (r.rights_expires_at IS NULL OR r.rights_expires_at > statement_timestamp())
      AND (r.worldwide OR country = ANY(receipt.countries))
      AND (r.state = 'published' OR (r.state = 'archived' AND r.archived_at >= r.published_at))
  );
$$;

CREATE FUNCTION public.puzivo_catalog_manifest(country text, after_id uuid)
RETURNS TABLE (id uuid, version integer, sha256 text, width integer, height integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM puzivo_rpc.catalog_manifest(country, after_id);
$$;

CREATE FUNCTION public.puzivo_catalog_object_allowed(target uuid, revision integer, hash text, country text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.catalog_object_allowed(target, revision, hash, country);
$$;

REVOKE ALL ON FUNCTION puzivo_rpc.catalog_manifest(text, uuid), public.puzivo_catalog_manifest(text, uuid),
  puzivo_rpc.catalog_object_allowed(uuid, integer, text, text), public.puzivo_catalog_object_allowed(uuid, integer, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA puzivo_rpc TO anon;
GRANT EXECUTE ON FUNCTION puzivo_rpc.catalog_manifest(text, uuid), public.puzivo_catalog_manifest(text, uuid),
  puzivo_rpc.catalog_object_allowed(uuid, integer, text, text), public.puzivo_catalog_object_allowed(uuid, integer, text, text)
  TO anon, authenticated;

-- Any country-specific change invalidates the opaque bootstrap version. Keeping
-- one token avoids storing visitor country or partitioning bootstrap caches.
DROP INDEX puzivo.catalog_worldwide_publication_boundary_idx;
DROP INDEX puzivo.catalog_worldwide_expiry_boundary_idx;
CREATE INDEX catalog_publication_boundary_idx ON puzivo.catalog_revisions (published_at)
  WHERE state = 'published';
CREATE INDEX catalog_expiry_boundary_idx ON puzivo.catalog_revisions (rights_expires_at)
  WHERE state = 'published' AND rights_expires_at IS NOT NULL;

CREATE OR REPLACE FUNCTION puzivo.advance_catalog_epoch()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND
    ROW(OLD.worldwide, OLD.state, OLD.published_at, OLD.rights_expires_at)
    IS NOT DISTINCT FROM ROW(NEW.worldwide, NEW.state, NEW.published_at, NEW.rights_expires_at) THEN
    RETURN NULL;
  END IF;
  IF (TG_OP <> 'INSERT' AND OLD.state = 'published') OR (TG_OP <> 'DELETE' AND NEW.state = 'published') THEN
    UPDATE puzivo.client_config SET catalog_epoch = catalog_epoch + 1 WHERE singleton;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION puzivo.catalog_cache_token()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT md5(catalog_epoch::text || ':' || COALESCE(extract(epoch FROM GREATEST(
    (SELECT max(published_at) FROM puzivo.catalog_revisions
      WHERE state = 'published' AND published_at <= statement_timestamp()),
    (SELECT max(rights_expires_at) FROM puzivo.catalog_revisions
      WHERE state = 'published' AND rights_expires_at <= statement_timestamp())
  ))::text, '0'))
  FROM puzivo.client_config WHERE singleton;
$$;

COMMIT;
