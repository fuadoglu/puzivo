BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
ALTER TABLE puzivo.league_members ADD CONSTRAINT league_member_scoped_id UNIQUE (league_id, id);

CREATE TABLE puzivo.league_seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES puzivo.leagues(id) ON DELETE RESTRICT,
  cadence text NOT NULL CHECK (cadence IN ('weekly','monthly')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','closed')),
  standings_finalized_at timestamptz,
  CHECK (isfinite(starts_at) AND isfinite(ends_at) AND ends_at > starts_at),
  CHECK (CASE cadence WHEN 'weekly' THEN
    starts_at AT TIME ZONE 'UTC' = date_trunc('week', starts_at AT TIME ZONE 'UTC')
      AND ends_at AT TIME ZONE 'UTC' = (starts_at AT TIME ZONE 'UTC') + interval '1 week'
  ELSE
    starts_at AT TIME ZONE 'UTC' = date_trunc('month', starts_at AT TIME ZONE 'UTC')
      AND ends_at AT TIME ZONE 'UTC' = (starts_at AT TIME ZONE 'UTC') + interval '1 month'
  END),
  CHECK (standings_finalized_at IS NULL OR (state = 'closed' AND standings_finalized_at >= ends_at)),
  UNIQUE (league_id,id),
  EXCLUDE USING gist (league_id extensions.gist_uuid_ops WITH =, (tstzrange(starts_at, ends_at, '[)')) WITH &&)
    WHERE (state IN ('published','closed'))
);
CREATE INDEX league_seasons_chronology_idx ON puzivo.league_seasons (league_id, starts_at DESC, id DESC);

CREATE TABLE puzivo.league_season_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL,
  season_id uuid NOT NULL,
  curated_puzzle_id uuid NOT NULL REFERENCES puzivo.official_puzzles(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  reference_ms integer NOT NULL CHECK (reference_ms > 0),
  UNIQUE (season_id, starts_at, curated_puzzle_id),
  FOREIGN KEY (league_id, season_id) REFERENCES puzivo.league_seasons(league_id, id) ON DELETE RESTRICT
);
CREATE INDEX league_season_challenges_curated_idx ON puzivo.league_season_challenges (curated_puzzle_id);

CREATE TABLE puzivo.league_season_standings (
  season_id uuid,
  league_id uuid NOT NULL,
  member_id uuid,
  position integer CHECK (position > 0),
  counted_results integer NOT NULL CHECK (counted_results > 0),
  points bigint NOT NULL CHECK (points BETWEEN 0 AND counted_results::bigint * 1000),
  elapsed_ms bigint NOT NULL CHECK (elapsed_ms >= counted_results),
  PRIMARY KEY (season_id, position),
  UNIQUE (season_id, member_id),
  FOREIGN KEY (league_id, season_id) REFERENCES puzivo.league_seasons(league_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (league_id, member_id) REFERENCES puzivo.league_members(league_id,id) ON DELETE SET NULL (member_id)
);
CREATE INDEX league_season_standings_membership_idx ON puzivo.league_season_standings (league_id,member_id) WHERE member_id IS NOT NULL;

CREATE FUNCTION puzivo.protect_league_season()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'draft' THEN RAISE EXCEPTION 'A season starts as a draft' USING ERRCODE = '23514'; END IF;
    RETURN NEW;
  END IF;
  IF OLD.state <> 'draft' AND ROW(NEW.id, NEW.league_id, NEW.cadence, NEW.starts_at, NEW.ends_at)
     IS DISTINCT FROM ROW(OLD.id, OLD.league_id, OLD.cadence, OLD.starts_at, OLD.ends_at)
    THEN RAISE EXCEPTION 'Published season dates and cadence are immutable' USING ERRCODE = '23514'; END IF;
  IF OLD.state = 'draft' AND NEW.state = 'published' THEN
    IF ROW(NEW.id, NEW.league_id, NEW.cadence, NEW.starts_at, NEW.ends_at)
       IS DISTINCT FROM ROW(OLD.id, OLD.league_id, OLD.cadence, OLD.starts_at, OLD.ends_at)
      THEN RAISE EXCEPTION 'Publish the saved season configuration' USING ERRCODE = '23514'; END IF;
    PERFORM 1 FROM puzivo.leagues WHERE id = NEW.league_id AND cadence = NEW.cadence FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The season must match the current league cadence' USING ERRCODE = '23514'; END IF;
    PERFORM 1 FROM puzivo.league_season_challenges AS c
    JOIN puzivo.official_puzzles AS p ON p.id = c.curated_puzzle_id
    JOIN puzivo.catalog_revisions AS a ON a.asset_id = p.asset_id AND a.version = p.asset_version
    WHERE c.season_id = NEW.id FOR SHARE OF a;
    IF NOT FOUND OR EXISTS (
      SELECT 1 FROM puzivo.league_season_challenges AS c
      JOIN puzivo.official_puzzles AS p ON p.id = c.curated_puzzle_id
      JOIN puzivo.catalog_revisions AS a ON a.asset_id = p.asset_id AND a.version = p.asset_version
      WHERE c.season_id = NEW.id AND (c.starts_at < NEW.starts_at OR c.ends_at > NEW.ends_at
        OR a.state <> 'published' OR NOT a.worldwide OR a.published_at > c.starts_at
        OR (a.rights_expires_at IS NOT NULL AND a.rights_expires_at < c.ends_at))
    ) THEN RAISE EXCEPTION 'A published season requires a fully licensed challenge schedule' USING ERRCODE = '23514'; END IF;
  ELSIF NEW.state IS DISTINCT FROM OLD.state AND NOT (
    OLD.state = 'published' AND NEW.state = 'closed' AND OLD.ends_at <= clock_timestamp()
  ) THEN RAISE EXCEPTION 'Invalid league season state change' USING ERRCODE = '23514'; END IF;
  IF OLD.standings_finalized_at IS NOT NULL AND NEW.standings_finalized_at IS DISTINCT FROM OLD.standings_finalized_at
    THEN RAISE EXCEPTION 'Season standings finalization cannot be changed' USING ERRCODE = '23514'; END IF;
  IF NEW.standings_finalized_at > clock_timestamp()
    THEN RAISE EXCEPTION 'Season standings cannot be finalized in the future' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER league_season_invariants BEFORE INSERT OR UPDATE ON puzivo.league_seasons
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_league_season();

CREATE FUNCTION puzivo.protect_league_season_challenge()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  season puzivo.league_seasons%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM 1 FROM puzivo.league_seasons WHERE id = OLD.season_id AND state = 'draft' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Published league challenges are immutable' USING ERRCODE = '23514'; END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF ROW(NEW.league_id, NEW.season_id) IS DISTINCT FROM ROW(OLD.league_id, OLD.season_id)
      THEN RAISE EXCEPTION 'A challenge belongs to one season' USING ERRCODE = '23514'; END IF;
  END IF;
  SELECT * INTO season FROM puzivo.league_seasons WHERE id = NEW.season_id AND league_id = NEW.league_id FOR SHARE;
  IF NOT FOUND OR season.state <> 'draft' OR NEW.starts_at < season.starts_at OR NEW.ends_at > season.ends_at
    THEN RAISE EXCEPTION 'A league challenge must fit its draft season' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER league_season_challenge_invariants BEFORE INSERT OR UPDATE OR DELETE ON puzivo.league_season_challenges
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_league_season_challenge();

CREATE FUNCTION puzivo.protect_league_season_standing()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.member_id IS NOT NULL AND NEW.member_id IS NULL
     AND ROW(NEW.season_id, NEW.league_id, NEW.position, NEW.counted_results, NEW.points, NEW.elapsed_ms)
     IS NOT DISTINCT FROM ROW(OLD.season_id, OLD.league_id, OLD.position, OLD.counted_results, OLD.points, OLD.elapsed_ms)
     AND NOT EXISTS (SELECT 1 FROM puzivo.league_members WHERE league_id = OLD.league_id AND id = OLD.member_id)
    THEN RETURN NEW; END IF;
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'League standings snapshots are immutable' USING ERRCODE = '23514'; END IF;
  PERFORM 1 FROM puzivo.league_seasons WHERE league_id = NEW.league_id AND id = NEW.season_id
    AND state = 'closed' AND standings_finalized_at IS NULL FOR SHARE;
  IF NOT FOUND OR NEW.member_id IS NULL THEN RAISE EXCEPTION 'Standings require a closed season and a scoped member' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER league_season_standings_invariants BEFORE INSERT OR UPDATE OR DELETE ON puzivo.league_season_standings
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_league_season_standing();

ALTER TABLE puzivo.league_seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_season_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_season_standings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.league_seasons, puzivo.league_season_challenges, puzivo.league_season_standings
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.protect_league_season(), puzivo.protect_league_season_challenge(), puzivo.protect_league_season_standing()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
