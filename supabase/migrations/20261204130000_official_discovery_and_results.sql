BEGIN;

CREATE TABLE puzivo.official_puzzles (
  id uuid PRIMARY KEY,
  asset_id uuid NOT NULL,
  asset_version integer NOT NULL,
  grid text NOT NULL CHECK (grid IN ('2x3', '3x4', '4x6', '5x7', '6x9', '8x12')),
  seed bigint NOT NULL CHECK (seed BETWEEN 1 AND 4294967295),
  generator_version text NOT NULL CHECK (generator_version ~ '^[a-z0-9-]{1,40}$'),
  ruleset text NOT NULL CHECK (ruleset ~ '^[a-z0-9-]{1,40}$'),
  FOREIGN KEY (asset_id, asset_version) REFERENCES puzivo.catalog_revisions(asset_id, version) ON DELETE RESTRICT
);

CREATE INDEX official_puzzles_asset_idx ON puzivo.official_puzzles (asset_id, asset_version);

CREATE TABLE puzivo.official_challenges (
  id uuid PRIMARY KEY,
  puzzle_id uuid NOT NULL REFERENCES puzivo.official_puzzles(id) ON DELETE RESTRICT,
  starts_at timestamptz(3) NOT NULL,
  ends_at timestamptz(3) NOT NULL,
  reference_ms integer NOT NULL CHECK (reference_ms > 0),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'cancelled')),
  CHECK (starts_at >= '2000-01-01T00:00:00Z' AND ends_at < '10000-01-01T00:00:00Z' AND ends_at > starts_at)
);

CREATE INDEX official_challenges_schedule_idx ON puzivo.official_challenges (starts_at DESC, id DESC)
  WHERE state = 'published';
CREATE INDEX official_challenges_puzzle_idx ON puzivo.official_challenges (puzzle_id);

CREATE TABLE puzivo.official_sessions (
  id uuid PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE RESTRICT,
  challenge_id uuid NOT NULL REFERENCES puzivo.official_challenges(id) ON DELETE RESTRICT,
  nonce_hash text NOT NULL UNIQUE CHECK (nonce_hash ~ '^[a-f0-9]{64}$'),
  started_at timestamptz(3) NOT NULL,
  expires_at timestamptz(3) NOT NULL CHECK (expires_at > started_at),
  ranking_country text,
  ranking_geo_version text,
  UNIQUE (player_id, challenge_id),
  CHECK ((ranking_country IS NULL) = (ranking_geo_version IS NULL)),
  FOREIGN KEY (ranking_geo_version, ranking_country)
    REFERENCES puzivo.geo_countries(geo_version, code) ON DELETE RESTRICT
);

CREATE INDEX official_sessions_challenge_idx ON puzivo.official_sessions (challenge_id);
CREATE INDEX official_sessions_geography_idx ON puzivo.official_sessions (ranking_geo_version, ranking_country)
  WHERE ranking_geo_version IS NOT NULL;

CREATE TABLE puzivo.official_results (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL UNIQUE REFERENCES puzivo.official_sessions(id) ON DELETE RESTRICT,
  status text NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected', 'review')),
  elapsed_ms integer CHECK (elapsed_ms > 0),
  points integer CHECK (points BETWEEN 0 AND 1000),
  transposition_cost integer CHECK (transposition_cost > 0),
  recorded_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  CHECK (
    (status = 'accepted' AND elapsed_ms IS NOT NULL AND points IS NOT NULL AND transposition_cost IS NOT NULL)
    OR (status <> 'accepted' AND elapsed_ms IS NULL AND points IS NULL AND transposition_cost IS NULL)
  )
);

CREATE FUNCTION puzivo.protect_official_puzzle()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Official puzzle configuration is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER official_puzzles_immutable
BEFORE UPDATE ON puzivo.official_puzzles FOR EACH ROW EXECUTE FUNCTION puzivo.protect_official_puzzle();

CREATE FUNCTION puzivo.protect_official_challenge()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (OLD.state <> 'draft' AND
      ROW(NEW.id, NEW.puzzle_id, NEW.starts_at, NEW.ends_at, NEW.reference_ms)
      IS DISTINCT FROM ROW(OLD.id, OLD.puzzle_id, OLD.starts_at, OLD.ends_at, OLD.reference_ms))
     OR (OLD.state = 'published' AND NEW.state = 'draft')
     OR (OLD.state = 'cancelled' AND NEW.state <> 'cancelled') THEN
    RAISE EXCEPTION 'Published challenge schedule is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER official_challenge_schedule_immutable
BEFORE UPDATE ON puzivo.official_challenges FOR EACH ROW EXECUTE FUNCTION puzivo.protect_official_challenge();

CREATE FUNCTION puzivo.validate_official_session()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Official session parameters are immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM puzivo.official_challenges
    WHERE id = NEW.challenge_id AND state = 'published'
      AND starts_at <= NEW.started_at AND NEW.expires_at <= ends_at
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Official session is outside its published challenge window' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER official_session_window
BEFORE INSERT OR UPDATE ON puzivo.official_sessions FOR EACH ROW EXECUTE FUNCTION puzivo.validate_official_session();

ALTER TABLE puzivo.official_puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.official_puzzles, puzivo.official_challenges, puzivo.official_sessions, puzivo.official_results
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.protect_official_puzzle(), puzivo.protect_official_challenge(), puzivo.validate_official_session()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY official_challenges_discover ON puzivo.official_challenges FOR SELECT TO authenticated
USING (state = 'published' AND starts_at <= statement_timestamp() AND (SELECT EXISTS(SELECT 1 FROM public.puzivo_profile_self)));

CREATE POLICY official_puzzles_discover ON puzivo.official_puzzles FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM puzivo.official_challenges AS c WHERE c.puzzle_id = official_puzzles.id));

CREATE POLICY official_sessions_read_owned ON puzivo.official_sessions FOR SELECT TO authenticated
USING (player_id = (SELECT id FROM public.puzivo_profile_self));

CREATE POLICY official_results_read_owned ON puzivo.official_results FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM puzivo.official_sessions AS s WHERE s.id = official_results.session_id));

GRANT SELECT (id, asset_id, asset_version, grid) ON puzivo.official_puzzles TO authenticated;
GRANT SELECT (id, puzzle_id, starts_at, ends_at) ON puzivo.official_challenges TO authenticated;
GRANT SELECT (id, challenge_id) ON puzivo.official_sessions TO authenticated;
GRANT SELECT (id, session_id, status, elapsed_ms, points) ON puzivo.official_results TO authenticated;

CREATE VIEW public.puzivo_challenges_self WITH (security_invoker = true) AS
SELECT c.id, c.starts_at AS "startsAt", c.ends_at AS "endsAt", p.grid,
  CASE
    WHEN r.status = 'accepted' THEN 'completed'
    WHEN c.ends_at <= statement_timestamp() THEN 'expired'
    WHEN s.id IS NOT NULL THEN 'attempted'
    ELSE 'available'
  END AS status
FROM puzivo.official_challenges AS c
JOIN puzivo.official_puzzles AS p ON p.id = c.puzzle_id
JOIN public.puzivo_catalog_public AS a ON a.id = p.asset_id AND a.version = p.asset_version
LEFT JOIN puzivo.official_sessions AS s ON s.challenge_id = c.id
LEFT JOIN puzivo.official_results AS r ON r.session_id = s.id;

CREATE VIEW public.puzivo_session_results_self WITH (security_invoker = true) AS
SELECT session_id AS "sessionId", id, status, elapsed_ms AS "elapsedMs", points
FROM puzivo.official_results;

REVOKE ALL ON public.puzivo_challenges_self, public.puzivo_session_results_self
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.puzivo_challenges_self, public.puzivo_session_results_self TO authenticated;

COMMIT;
