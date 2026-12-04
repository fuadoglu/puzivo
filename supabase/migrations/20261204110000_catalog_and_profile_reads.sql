BEGIN;

-- This table is for candidate public catalog assets only. Private and quarantined media use separate storage.
CREATE TABLE puzivo.catalog_revisions (
  asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  width integer NOT NULL CHECK (width BETWEEN 2 AND 8192),
  height integer NOT NULL CHECK (height BETWEEN 3 AND 12288),
  source_url text NOT NULL CHECK (source_url ~ '^https://[^[:space:]]+$' AND length(source_url) <= 2048),
  license_key text NOT NULL CHECK (length(btrim(license_key)) BETWEEN 1 AND 120),
  credit text NOT NULL CHECK (length(btrim(credit)) BETWEEN 1 AND 240),
  worldwide boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'archived')),
  published_at timestamptz,
  rights_expires_at timestamptz,
  PRIMARY KEY (asset_id, version),
  CHECK (width * 3 = height * 2),
  CHECK (state <> 'published' OR published_at IS NOT NULL),
  CHECK (rights_expires_at > published_at)
);

CREATE UNIQUE INDEX catalog_one_published_revision_idx
  ON puzivo.catalog_revisions (asset_id) WHERE state = 'published';

CREATE FUNCTION puzivo.enforce_catalog_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF ROW(NEW.asset_id, NEW.version, NEW.sha256, NEW.width, NEW.height, NEW.source_url, NEW.license_key, NEW.credit)
      IS DISTINCT FROM
     ROW(OLD.asset_id, OLD.version, OLD.sha256, OLD.width, OLD.height, OLD.source_url, OLD.license_key, OLD.credit) THEN
    RAISE EXCEPTION 'Catalog revision content and provenance are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER catalog_revision_immutable
BEFORE UPDATE ON puzivo.catalog_revisions FOR EACH ROW EXECUTE FUNCTION puzivo.enforce_catalog_revision();

ALTER TABLE puzivo.catalog_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.catalog_revisions FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.enforce_catalog_revision() FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY catalog_read_published_worldwide ON puzivo.catalog_revisions
FOR SELECT TO anon, authenticated
USING (
  state = 'published'
  AND worldwide
  AND published_at <= statement_timestamp()
  AND (rights_expires_at IS NULL OR rights_expires_at > statement_timestamp())
);

-- Column grants allow the security-invoker projections. The base schema stays
-- absent from PostgREST's exposed schemas and has no API role USAGE grant.
GRANT SELECT (asset_id, version, sha256, width, height) ON puzivo.catalog_revisions TO anon, authenticated;

CREATE VIEW public.puzivo_catalog_public WITH (security_invoker = true) AS
SELECT asset_id AS id, version, sha256, width, height
FROM puzivo.catalog_revisions;

REVOKE ALL ON public.puzivo_catalog_public FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.puzivo_catalog_public TO anon, authenticated;

CREATE POLICY profile_read_self ON puzivo.profiles FOR SELECT TO authenticated
USING (
  -- PostgREST writes the claims only after verifying the bearer token. The
  -- settings form also supports Supabase's standalone PostgreSQL image.
  id = (
    SELECT CASE WHEN pg_input_is_valid(claims->>'sub', 'uuid') THEN (claims->>'sub')::uuid END
    FROM (SELECT NULLIF(current_setting('request.jwt.claims', true), '')::jsonb AS claims) jwt
  )
  AND access_state = 'active'
  AND jsonb_typeof((SELECT NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->'is_anonymous') = 'boolean'
);

GRANT SELECT (id, player_number, nickname, locale, ranking_country) ON puzivo.profiles TO authenticated;

CREATE VIEW public.puzivo_profile_self WITH (security_invoker = true) AS
SELECT id, player_number::text AS "playerNumber", nickname, locale,
  ranking_country AS "rankingCountry",
  CASE WHEN (SELECT NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->'is_anonymous' = 'true'::jsonb THEN 'guest' ELSE 'registered' END AS "accountType"
FROM puzivo.profiles;

REVOKE ALL ON public.puzivo_profile_self FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.puzivo_profile_self TO authenticated;

COMMIT;
