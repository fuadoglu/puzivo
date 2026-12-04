BEGIN;

CREATE TABLE puzivo.official_score_totals (
  result_id uuid PRIMARY KEY REFERENCES puzivo.official_results(id) ON DELETE RESTRICT,
  points integer NOT NULL CHECK (points BETWEEN 0 AND 1000)
);

CREATE TABLE puzivo.official_score_ledger (
  event_id uuid PRIMARY KEY,
  result_id uuid NOT NULL REFERENCES puzivo.official_results(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('award','correction')),
  points_delta integer NOT NULL CHECK (points_delta BETWEEN -1000 AND 1000),
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  reason text,
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK ((event_type = 'award' AND event_id = result_id AND points_delta >= 0 AND actor_id IS NULL AND reason IS NULL)
    OR (event_type = 'correction' AND event_id <> result_id AND points_delta <> 0 AND reason IS NOT NULL
      AND char_length(reason) BETWEEN 1 AND 300 AND reason ~ '[^[:space:]]' AND reason !~ '[[:cntrl:]]'))
);
CREATE INDEX official_score_ledger_result_idx ON puzivo.official_score_ledger(result_id,recorded_at,event_id);
CREATE INDEX official_score_ledger_actor_idx ON puzivo.official_score_ledger(actor_id) WHERE actor_id IS NOT NULL;

CREATE FUNCTION puzivo.apply_official_score_entry()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.event_type = 'award' THEN
    PERFORM 1 FROM puzivo.official_results WHERE id = NEW.result_id AND status = 'accepted' AND points = NEW.points_delta FOR KEY SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The award must match an accepted official result' USING ERRCODE = '23514'; END IF;
    INSERT INTO puzivo.official_score_totals(result_id, points) VALUES (NEW.result_id, NEW.points_delta);
  ELSE
    PERFORM 1 FROM puzivo.profiles WHERE id = NEW.actor_id AND access_state = 'active' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A score correction requires an active audit actor' USING ERRCODE = '23514'; END IF;
    UPDATE puzivo.official_score_totals SET points = points + NEW.points_delta
      WHERE result_id = NEW.result_id AND points + NEW.points_delta BETWEEN 0 AND 1000;
    IF NOT FOUND THEN RAISE EXCEPTION 'The correction must preserve the accepted score bounds' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER official_score_ledger_effect AFTER INSERT ON puzivo.official_score_ledger
  FOR EACH ROW EXECUTE FUNCTION puzivo.apply_official_score_entry();

CREATE FUNCTION puzivo.protect_official_score_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.actor_id IS NULL AND OLD.actor_id IS NOT NULL
     AND ROW(NEW.event_id, NEW.result_id, NEW.event_type, NEW.points_delta, NEW.reason, NEW.recorded_at)
     IS NOT DISTINCT FROM ROW(OLD.event_id, OLD.result_id, OLD.event_type, OLD.points_delta, OLD.reason, OLD.recorded_at)
     AND NOT EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = OLD.actor_id)
    THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Official score history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER official_score_ledger_immutable BEFORE UPDATE OR DELETE ON puzivo.official_score_ledger
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_official_score_history();

CREATE FUNCTION puzivo.record_official_score()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'accepted' THEN
    IF NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Accepted results require audited corrections' USING ERRCODE = '23514'; END IF;
  ELSIF NEW.status = 'accepted' THEN
    INSERT INTO puzivo.official_score_ledger(event_id, result_id, event_type, points_delta)
    VALUES (NEW.id, NEW.id, 'award', NEW.points);
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER official_result_records_score AFTER INSERT OR UPDATE ON puzivo.official_results
  FOR EACH ROW EXECUTE FUNCTION puzivo.record_official_score();

INSERT INTO puzivo.official_score_ledger(event_id, result_id, event_type, points_delta, recorded_at)
SELECT id, id, 'award', points, recorded_at FROM puzivo.official_results WHERE status = 'accepted';

ALTER TABLE puzivo.official_score_totals ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.official_score_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.official_score_totals, puzivo.official_score_ledger FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.apply_official_score_entry(), puzivo.protect_official_score_history(), puzivo.record_official_score()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
