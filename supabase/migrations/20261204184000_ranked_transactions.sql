BEGIN;

CREATE TABLE puzivo.official_play_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false
);
INSERT INTO puzivo.official_play_settings DEFAULT VALUES;

ALTER TABLE puzivo.official_sessions ADD COLUMN start_key_digest text CHECK (start_key_digest ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX official_start_key_idx ON puzivo.official_sessions(player_id,start_key_digest) WHERE start_key_digest IS NOT NULL;
ALTER TABLE puzivo.official_sessions ADD CONSTRAINT official_session_actor UNIQUE (id,player_id);
ALTER TABLE puzivo.official_results ADD CONSTRAINT official_result_session_identity UNIQUE (session_id,id);

CREATE TABLE puzivo.official_submissions (
  session_id uuid PRIMARY KEY,
  player_id uuid NOT NULL,
  key_digest text NOT NULL CHECK (key_digest ~ '^[0-9a-f]{64}$'),
  replay_digest text NOT NULL CHECK (replay_digest ~ '^[0-9a-f]{64}$'),
  result_id uuid NOT NULL,
  FOREIGN KEY (session_id,player_id) REFERENCES puzivo.official_sessions(id,player_id) ON DELETE RESTRICT,
  FOREIGN KEY (session_id,result_id) REFERENCES puzivo.official_results(session_id,id) ON DELETE RESTRICT,
  UNIQUE (player_id,key_digest)
);
CREATE TABLE puzivo.official_request_limits (
  player_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text CHECK (action IN ('start','inspect')),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 30),
  PRIMARY KEY (player_id,action)
);
ALTER TABLE puzivo.official_play_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.official_play_settings, puzivo.official_submissions, puzivo.official_request_limits
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.official_transaction(operation text, actor_key uuid, resource_key uuid,
  request_digest text, nonce_digest text, content_digest text, elapsed integer, move_cost integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account puzivo.profiles%ROWTYPE;
  session puzivo.official_sessions%ROWTYPE;
  puzzle puzivo.official_puzzles%ROWTYPE;
  challenge puzivo.official_challenges%ROWTYPE;
  asset puzivo.catalog_revisions%ROWTYPE;
  receipt puzivo.official_submissions%ROWTYPE;
  result puzivo.official_results%ROWTYPE;
  now_at timestamptz(3);
  deadline timestamptz(3);
  window_value timestamptz;
  geo_id text;
  accepted_elapsed integer;
  max_elapsed integer;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF operation IS NULL OR operation NOT IN ('start','inspect','submit') OR actor_key IS NULL OR resource_key IS NULL
     OR COALESCE(request_digest, '') !~ '^[0-9a-f]{64}$' OR COALESCE(nonce_digest, '') !~ '^[0-9a-f]{64}$'
     OR (operation <> 'start' AND COALESCE(content_digest, '') !~ '^[0-9a-f]{64}$')
     OR (operation = 'submit' AND ((elapsed IS NULL) <> (move_cost IS NULL)))
    THEN RETURN '{"status":400}'::jsonb; END IF;
  PERFORM 1 FROM puzivo.official_play_settings WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":503}'::jsonb; END IF;
  SELECT * INTO account FROM puzivo.profiles WHERE id = actor_key AND access_state = 'active' FOR UPDATE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  now_at := clock_timestamp();

  IF operation = 'start' THEN
    SELECT * INTO session FROM puzivo.official_sessions WHERE player_id = actor_key AND start_key_digest = request_digest;
    IF FOUND AND (session.challenge_id <> resource_key OR session.nonce_hash <> nonce_digest)
      THEN RETURN '{"status":409}'::jsonb; END IF;
    IF session.id IS NULL AND EXISTS (
      SELECT 1 FROM puzivo.official_sessions WHERE player_id = actor_key AND challenge_id = resource_key
    ) THEN RETURN '{"status":409}'::jsonb; END IF;
  ELSE
    SELECT * INTO session FROM puzivo.official_sessions WHERE id = resource_key AND player_id = actor_key;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
    IF session.nonce_hash <> nonce_digest THEN RETURN '{"status":409}'::jsonb; END IF;
    SELECT * INTO receipt FROM puzivo.official_submissions WHERE player_id = actor_key AND key_digest = request_digest;
    IF FOUND THEN
      IF receipt.session_id <> session.id OR receipt.replay_digest <> content_digest THEN RETURN '{"status":409}'::jsonb; END IF;
      SELECT * INTO STRICT result FROM puzivo.official_results WHERE id = receipt.result_id;
      RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',result.id,'status',result.status));
    END IF;
    IF EXISTS (SELECT 1 FROM puzivo.official_results WHERE session_id = session.id)
      THEN RETURN '{"status":409}'::jsonb; END IF;
  END IF;

  IF operation = 'inspect' OR (operation = 'start' AND session.id IS NULL) THEN
    window_value := date_trunc('minute', now_at);
    INSERT INTO puzivo.official_request_limits AS limits (player_id, action, window_start, attempts)
      VALUES (actor_key,operation,window_value,1)
      ON CONFLICT (player_id,action) DO UPDATE SET
        window_start = greatest(limits.window_start,excluded.window_start),
        attempts = CASE WHEN limits.window_start < excluded.window_start THEN 1 ELSE limits.attempts + 1 END
      WHERE limits.window_start < excluded.window_start OR limits.attempts < 30;
    IF NOT FOUND THEN RETURN '{"status":429}'::jsonb; END IF;
  END IF;

  SELECT * INTO challenge FROM puzivo.official_challenges WHERE id = COALESCE(session.challenge_id, resource_key)
    AND state = 'published' AND starts_at <= now_at AND ends_at > now_at FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  SELECT * INTO STRICT puzzle FROM puzivo.official_puzzles WHERE id = challenge.puzzle_id;
  IF puzzle.ruleset <> 'ranked-v1' OR puzzle.generator_version <> 'xorshift32-fy-v1' THEN RETURN '{"status":503}'::jsonb; END IF;
  SELECT * INTO asset FROM puzivo.catalog_revisions WHERE asset_id = puzzle.asset_id AND version = puzzle.asset_version
    AND worldwide AND state = 'published' AND published_at <= now_at
    AND (rights_expires_at IS NULL OR rights_expires_at > now_at) FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  IF session.id IS NOT NULL AND session.expires_at <= now_at THEN RETURN '{"status":409}'::jsonb; END IF;

  IF operation = 'start' THEN
    IF session.id IS NULL THEN
      deadline := least(challenge.ends_at, now_at + interval '20 minutes', asset.rights_expires_at);
      IF deadline <= now_at THEN RETURN '{"status":409}'::jsonb; END IF;
      SELECT v.geo_version INTO geo_id FROM puzivo.client_config AS conf JOIN puzivo.geo_countries AS v ON v.geo_version = conf.geo_version
      WHERE conf.singleton AND v.code = account.ranking_country;
      INSERT INTO puzivo.official_sessions(id,player_id,challenge_id,nonce_hash,started_at,expires_at,ranking_country,ranking_geo_version,start_key_digest)
      VALUES (gen_random_uuid(),actor_key,resource_key,nonce_digest,now_at,deadline,
        CASE WHEN geo_id IS NOT NULL THEN account.ranking_country END,geo_id,request_digest) RETURNING * INTO session;
    END IF;
    RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',session.id,'challengeId',challenge.id,
      'grid',puzzle.grid,'seed',puzzle.seed,'ruleset',puzzle.ruleset,'generatorVersion',puzzle.generator_version,
      'assetHash',asset.sha256,'startedAt',session.started_at,'expiresAt',session.expires_at));
  END IF;

  max_elapsed := greatest(0, least(2147483647, floor(extract(epoch FROM now_at - session.started_at) * 1000)))::integer;
  IF operation = 'inspect' THEN
    RETURN jsonb_build_object('status',200,'body',jsonb_build_object('grid',puzzle.grid,'seed',puzzle.seed,
      'ruleset',puzzle.ruleset,'generatorVersion',puzzle.generator_version,'elapsedMs',max_elapsed));
  END IF;
  IF elapsed IS NOT NULL AND (elapsed < 1 OR elapsed > max_elapsed OR move_cost NOT BETWEEN 1 AND 192000)
    THEN RETURN '{"status":400}'::jsonb; END IF;
  accepted_elapsed := CASE WHEN elapsed IS NULL THEN NULL ELSE elapsed END;
  INSERT INTO puzivo.official_results(id,session_id,status,elapsed_ms,points,transposition_cost)
  VALUES (gen_random_uuid(),session.id, CASE WHEN accepted_elapsed IS NULL THEN 'rejected' ELSE 'accepted' END, accepted_elapsed,
    CASE WHEN accepted_elapsed IS NOT NULL THEN least(1000, challenge.reference_ms::bigint * 1000 / accepted_elapsed) END, move_cost)
  RETURNING * INTO result;
  INSERT INTO puzivo.official_submissions VALUES (session.id,actor_key,request_digest,content_digest,result.id);
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',result.id,'status',result.status));
END;
$$;

CREATE FUNCTION public.puzivo_official_transaction(operation text, actor_key uuid, resource_key uuid,
  request_digest text, nonce_digest text, content_digest text, elapsed integer, move_cost integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.official_transaction(operation,actor_key,resource_key,request_digest,nonce_digest,content_digest,elapsed,move_cost);
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.official_transaction(text,uuid,uuid,text,text,text,integer,integer),
  public.puzivo_official_transaction(text,uuid,uuid,text,text,text,integer,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA puzivo_rpc TO service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.official_transaction(text,uuid,uuid,text,text,text,integer,integer),
  public.puzivo_official_transaction(text,uuid,uuid,text,text,text,integer,integer) TO service_role;

COMMIT;
