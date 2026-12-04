BEGIN;

CREATE TABLE puzivo.geo_versions (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]{1,64}$'),
  sealed boolean NOT NULL DEFAULT false,
  UNIQUE (id, sealed)
);

CREATE TABLE puzivo.geo_countries (
  geo_version text NOT NULL REFERENCES puzivo.geo_versions(id) ON DELETE RESTRICT,
  code text NOT NULL CHECK (code ~ '^[A-Z]{2}$'),
  region text CHECK (region IN ('AFRICA', 'AMERICAS', 'ASIA', 'EUROPE', 'OCEANIA')),
  PRIMARY KEY (geo_version, code)
);

CREATE TABLE puzivo.client_config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  config_version integer NOT NULL CHECK (config_version > 0),
  geo_version text NOT NULL,
  geo_sealed boolean GENERATED ALWAYS AS (true) STORED,
  catalog_epoch bigint NOT NULL DEFAULT 0 CHECK (catalog_epoch >= 0),
  FOREIGN KEY (geo_version, geo_sealed) REFERENCES puzivo.geo_versions(id, sealed) ON DELETE RESTRICT
);

INSERT INTO puzivo.geo_versions (id) VALUES ('m49-2026-12-04');
-- ISO alpha-2 and primary region from UN M49. TW uses CLDR 49 Eastern Asia.
-- AQ is the ungrouped UN M49 entry. See ADR-0005 for provenance.
INSERT INTO puzivo.geo_countries (geo_version, code, region)
SELECT 'm49-2026-12-04', code, region
FROM (VALUES
  ('AFRICA', 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH '
      || 'ER ET GA GH GM GN GQ GW IO KE KM LR LS LY MA '
      || 'MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL '
      || 'SN SO SS ST SZ TD TF TG TN TZ UG YT ZA ZM ZW'),
  ('AMERICAS', 'AG AI AR AW BB BL BM BO BQ BR BS BV BZ CA CL '
      || 'CO CR CU CW DM DO EC FK GD GF GL GP GS GT GY '
      || 'HN HT JM KN KY LC MF MQ MS MX NI PA PE PM PR '
      || 'PY SR SV SX TC TT US UY VC VE VG VI'),
  ('ASIA', 'AE AF AM AZ BD BH BN BT CN CY GE HK ID IL IN '
      || 'IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN '
      || 'MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL '
      || 'TM TR TW UZ VN YE'),
  ('EUROPE', 'AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI '
      || 'FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT '
      || 'LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE '
      || 'SI SJ SK SM UA VA'),
  ('OCEANIA', 'AS AU CC CK CX FJ FM GU HM KI MH MP NC NF NR '
      || 'NU NZ PF PG PN PW SB TK TO TV UM VU WF WS'),
  (NULL, 'AQ')
) AS areas(region, codes)
CROSS JOIN LATERAL unnest(string_to_array(codes, ' ')) AS country(code);

UPDATE puzivo.geo_versions SET sealed = true WHERE id = 'm49-2026-12-04';
INSERT INTO puzivo.client_config (config_version, geo_version) VALUES (1, 'm49-2026-12-04');

ALTER TABLE puzivo.geo_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.geo_countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.client_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.geo_versions, puzivo.geo_countries, puzivo.client_config
  FROM PUBLIC, anon, authenticated, service_role;

-- Populate a new version, seal it, and only then point client_config at it.
CREATE FUNCTION puzivo.protect_geo_countries()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Geography rows are append-only' USING ERRCODE = '23514';
  END IF;
  IF (SELECT sealed FROM puzivo.geo_versions WHERE id = NEW.geo_version FOR SHARE) THEN
    RAISE EXCEPTION 'Active and historical geography mappings are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER geo_countries_immutable
BEFORE INSERT OR UPDATE OR DELETE ON puzivo.geo_countries
FOR EACH ROW EXECUTE FUNCTION puzivo.protect_geo_countries();
REVOKE ALL ON FUNCTION puzivo.protect_geo_countries() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo.protect_geo_versions()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.sealed OR (TG_OP = 'UPDATE' AND NEW.id IS DISTINCT FROM OLD.id) THEN
    RAISE EXCEPTION 'Sealed geography versions are immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF NEW.sealed AND (SELECT count(*) FROM puzivo.geo_countries WHERE geo_version = OLD.id) NOT BETWEEN 1 AND 249 THEN
    RAISE EXCEPTION 'A sealed geography version must fit the country reference page' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER geo_versions_immutable
BEFORE UPDATE OR DELETE ON puzivo.geo_versions
FOR EACH ROW EXECUTE FUNCTION puzivo.protect_geo_versions();
REVOKE ALL ON FUNCTION puzivo.protect_geo_versions() FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY client_config_read ON puzivo.client_config FOR SELECT TO anon, authenticated USING (singleton);
CREATE POLICY geo_countries_read_current ON puzivo.geo_countries FOR SELECT TO anon, authenticated
USING (geo_version = (SELECT geo_version FROM puzivo.client_config WHERE singleton));

GRANT SELECT (singleton, config_version, geo_version) ON puzivo.client_config TO anon, authenticated;
GRANT SELECT (geo_version, code, region) ON puzivo.geo_countries TO anon, authenticated;

CREATE VIEW public.puzivo_countries_public WITH (security_invoker = true) AS
SELECT code, region, geo_version AS "geoVersion",
  (SELECT count(*)::integer FROM puzivo.geo_countries) AS "countryCount"
FROM puzivo.geo_countries;
REVOKE ALL ON public.puzivo_countries_public FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.puzivo_countries_public TO anon, authenticated;

CREATE INDEX catalog_worldwide_publication_boundary_idx ON puzivo.catalog_revisions (published_at)
  WHERE state = 'published' AND worldwide;
CREATE INDEX catalog_worldwide_expiry_boundary_idx ON puzivo.catalog_revisions (rights_expires_at)
  WHERE state = 'published' AND worldwide AND rights_expires_at IS NOT NULL;

CREATE FUNCTION puzivo.advance_catalog_epoch()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND
    ROW(OLD.worldwide, OLD.state, OLD.published_at, OLD.rights_expires_at)
    IS NOT DISTINCT FROM ROW(NEW.worldwide, NEW.state, NEW.published_at, NEW.rights_expires_at) THEN
    RETURN NULL;
  END IF;
  IF (TG_OP <> 'INSERT' AND OLD.worldwide AND OLD.state = 'published') OR
     (TG_OP <> 'DELETE' AND NEW.worldwide AND NEW.state = 'published') THEN
    UPDATE puzivo.client_config SET catalog_epoch = catalog_epoch + 1 WHERE singleton;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER catalog_epoch_changes
AFTER INSERT OR UPDATE OR DELETE ON puzivo.catalog_revisions
FOR EACH ROW EXECUTE FUNCTION puzivo.advance_catalog_epoch();
REVOKE ALL ON FUNCTION puzivo.advance_catalog_epoch() FROM PUBLIC, anon, authenticated, service_role;

-- Fixed queries expose only a cache token. Neither scheduled timestamps nor
-- internal rows are exposed to callers. Range indexes bound the two lookups.
CREATE FUNCTION puzivo.catalog_cache_token()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT md5(catalog_epoch::text || ':' || COALESCE(extract(epoch FROM GREATEST(
    (SELECT max(published_at) FROM puzivo.catalog_revisions
      WHERE state = 'published' AND worldwide AND published_at <= statement_timestamp()),
    (SELECT max(rights_expires_at) FROM puzivo.catalog_revisions
      WHERE state = 'published' AND worldwide AND rights_expires_at <= statement_timestamp())
  ))::text, '0'))
  FROM puzivo.client_config WHERE singleton;
$$;

REVOKE ALL ON FUNCTION puzivo.catalog_cache_token() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo.catalog_cache_token() TO anon, authenticated;

CREATE VIEW public.puzivo_bootstrap_public WITH (security_invoker = true) AS
SELECT config_version AS "configVersion", puzivo.catalog_cache_token() AS "catalogVersion",
  ARRAY['en']::text[] AS "supportedLocales"
FROM puzivo.client_config WHERE singleton;
REVOKE ALL ON public.puzivo_bootstrap_public FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.puzivo_bootstrap_public TO anon, authenticated;

COMMIT;
