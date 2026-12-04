BEGIN;

CREATE TABLE puzivo.ranking_country_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('confirmed','withdrawn','legacy')),
  country text,
  previous_country text CHECK (previous_country ~ '^[A-Z]{2}$'),
  geo_version text NOT NULL,
  geo_sealed boolean GENERATED ALWAYS AS (true) STORED,
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK ((action = 'withdrawn') = (country IS NULL)),
  FOREIGN KEY (geo_version, geo_sealed) REFERENCES puzivo.geo_versions(id, sealed) ON DELETE RESTRICT,
  FOREIGN KEY (geo_version, country) REFERENCES puzivo.geo_countries(geo_version, code) ON DELETE RESTRICT
);
CREATE INDEX ranking_country_history_player_idx ON puzivo.ranking_country_history (player_id, recorded_at DESC, id DESC);
CREATE INDEX ranking_country_history_geography_idx ON puzivo.ranking_country_history (geo_version, country);

INSERT INTO puzivo.ranking_country_history(player_id, action, country, geo_version)
SELECT p.id, 'legacy', c.code, c.geo_version FROM puzivo.profiles AS p
JOIN puzivo.client_config AS config ON config.singleton
JOIN puzivo.geo_countries AS c ON c.geo_version = config.geo_version AND c.code = p.ranking_country;

CREATE FUNCTION puzivo.apply_ranking_country_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  current_country text;
  last_confirmation timestamptz;
  active_version text;
BEGIN
  IF TG_OP = 'UPDATE' OR (TG_OP = 'DELETE' AND EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = OLD.player_id))
    THEN RAISE EXCEPTION 'Ranking country history is immutable' USING ERRCODE = '23514'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.action = 'legacy' THEN RAISE EXCEPTION 'Legacy import is closed' USING ERRCODE = '23514'; END IF;

  SELECT ranking_country INTO current_country FROM puzivo.profiles WHERE id = NEW.player_id AND access_state = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ranking country requires an active profile' USING ERRCODE = '23514'; END IF;
  IF NEW.country IS NOT DISTINCT FROM current_country
    THEN RAISE EXCEPTION 'Ranking country change must alter the current value' USING ERRCODE = '23514'; END IF;
  SELECT geo_version INTO active_version FROM puzivo.client_config WHERE singleton FOR SHARE;
  IF NEW.geo_version IS DISTINCT FROM active_version
    THEN RAISE EXCEPTION 'Ranking country requires the current sealed geography version' USING ERRCODE = '23514'; END IF;

  NEW.recorded_at := clock_timestamp();
  NEW.previous_country := current_country;
  IF NEW.action = 'confirmed' THEN
    SELECT recorded_at INTO last_confirmation FROM puzivo.ranking_country_history
      WHERE player_id = NEW.player_id AND action IN ('confirmed','legacy') ORDER BY recorded_at DESC,id DESC LIMIT 1;
    IF last_confirmation > NEW.recorded_at - interval '720 hours'
      THEN RAISE EXCEPTION 'Ranking country changes require a 30-day interval' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ranking_country_history_guard BEFORE INSERT OR UPDATE OR DELETE ON puzivo.ranking_country_history
  FOR EACH ROW EXECUTE FUNCTION puzivo.apply_ranking_country_history();

CREATE FUNCTION puzivo.sync_ranking_country_profile()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  UPDATE puzivo.profiles SET ranking_country = NEW.country WHERE id = NEW.player_id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER ranking_country_history_applied AFTER INSERT ON puzivo.ranking_country_history
  FOR EACH ROW EXECUTE FUNCTION puzivo.sync_ranking_country_profile();

ALTER TABLE puzivo.ranking_country_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.ranking_country_history FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.apply_ranking_country_history(), puzivo.sync_ranking_country_profile()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
