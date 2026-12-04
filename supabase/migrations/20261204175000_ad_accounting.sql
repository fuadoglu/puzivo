BEGIN;

ALTER TABLE puzivo.ad_campaigns ADD CONSTRAINT ad_campaign_billing_snapshot
  UNIQUE (id, currency, billing_model, price_minor);
ALTER TABLE puzivo.ad_creative_revisions ADD CONSTRAINT ad_creative_campaign_identity UNIQUE (campaign_id, id);

CREATE TABLE puzivo.ad_daily_balances (
  campaign_id uuid REFERENCES puzivo.ad_campaigns(id) ON DELETE RESTRICT,
  budget_day date,
  budget_milli_minor bigint NOT NULL CHECK (budget_milli_minor >= 0 AND budget_milli_minor % 1000 = 0),
  reserved_milli_minor bigint NOT NULL DEFAULT 0 CHECK (reserved_milli_minor BETWEEN 0 AND budget_milli_minor),
  spent_milli_minor bigint NOT NULL DEFAULT 0 CHECK (spent_milli_minor >= 0 AND spent_milli_minor <= budget_milli_minor - reserved_milli_minor),
  PRIMARY KEY (campaign_id, budget_day)
);

CREATE TABLE puzivo.ad_direct_decisions (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL,
  creative_id uuid NOT NULL,
  opportunity_id uuid NOT NULL UNIQUE,
  player_id uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  geo_version text NOT NULL,
  country text NOT NULL,
  placement text NOT NULL CHECK (placement IN ('next_level','sponsored_collection')),
  currency text NOT NULL,
  billing_model text NOT NULL CHECK (billing_model IN ('cpm','cpc')),
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 9223372036854775),
  amount_milli_minor bigint GENERATED ALWAYS AS (CASE billing_model WHEN 'cpm' THEN price_minor ELSE price_minor * 1000 END) STORED,
  token_digest bytea NOT NULL UNIQUE CHECK (octet_length(token_digest) = 32),
  reserved_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  expires_at timestamptz NOT NULL CHECK (expires_at > reserved_at),
  budget_day date GENERATED ALWAYS AS ((reserved_at AT TIME ZONE 'UTC')::date) STORED,
  reservation_kind text GENERATED ALWAYS AS ('reserve'::text) STORED,
  UNIQUE (id, billing_model, amount_milli_minor),
  FOREIGN KEY (campaign_id, creative_id) REFERENCES puzivo.ad_creative_revisions(campaign_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (campaign_id, geo_version) REFERENCES puzivo.ad_campaigns(id, geo_version) ON DELETE RESTRICT,
  FOREIGN KEY (geo_version, country) REFERENCES puzivo.geo_countries(geo_version, code) ON DELETE RESTRICT,
  FOREIGN KEY (campaign_id, currency, billing_model, price_minor)
    REFERENCES puzivo.ad_campaigns(id, currency, billing_model, price_minor) ON DELETE RESTRICT,
  FOREIGN KEY (campaign_id, budget_day) REFERENCES puzivo.ad_daily_balances(campaign_id, budget_day) ON DELETE RESTRICT
);
CREATE INDEX ad_direct_decisions_expiry_idx ON puzivo.ad_direct_decisions (expires_at, id);
CREATE INDEX ad_direct_decisions_day_idx ON puzivo.ad_direct_decisions (campaign_id, budget_day);
CREATE INDEX ad_direct_decisions_creative_idx ON puzivo.ad_direct_decisions (campaign_id, creative_id);
CREATE INDEX ad_direct_decisions_player_idx ON puzivo.ad_direct_decisions (player_id) WHERE player_id IS NOT NULL;

CREATE TABLE puzivo.ad_direct_events (
  decision_id uuid REFERENCES puzivo.ad_direct_decisions(id) ON DELETE RESTRICT,
  event_type text CHECK (event_type IN ('served','viewable','click')),
  id uuid NOT NULL UNIQUE,
  verified_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  required_event text GENERATED ALWAYS AS (CASE WHEN event_type <> 'served' THEN 'served' END) STORED,
  PRIMARY KEY (decision_id, event_type),
  FOREIGN KEY (decision_id, required_event) REFERENCES puzivo.ad_direct_events(decision_id, event_type) ON DELETE RESTRICT
);

CREATE TABLE puzivo.ad_budget_ledger (
  decision_id uuid,
  kind text CHECK (kind IN ('reserve','settle','release')),
  billing_model text NOT NULL,
  amount_milli_minor bigint NOT NULL CHECK (amount_milli_minor >= 0),
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  required_reservation text GENERATED ALWAYS AS (CASE WHEN kind <> 'reserve' THEN 'reserve' END) STORED,
  billing_event text GENERATED ALWAYS AS (CASE WHEN kind = 'settle' THEN CASE billing_model WHEN 'cpm' THEN 'viewable' ELSE 'click' END END) STORED,
  PRIMARY KEY (decision_id, kind),
  FOREIGN KEY (decision_id, billing_model, amount_milli_minor)
    REFERENCES puzivo.ad_direct_decisions(id, billing_model, amount_milli_minor) ON DELETE RESTRICT,
  FOREIGN KEY (decision_id, required_reservation) REFERENCES puzivo.ad_budget_ledger(decision_id, kind) ON DELETE RESTRICT,
  FOREIGN KEY (decision_id, billing_event) REFERENCES puzivo.ad_direct_events(decision_id, event_type) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX ad_budget_ledger_one_terminal ON puzivo.ad_budget_ledger (decision_id) WHERE kind IN ('settle','release');
ALTER TABLE puzivo.ad_direct_decisions ADD CONSTRAINT ad_decision_requires_reservation
  FOREIGN KEY (id, reservation_kind) REFERENCES puzivo.ad_budget_ledger(decision_id, kind) DEFERRABLE INITIALLY DEFERRED;

CREATE FUNCTION puzivo.apply_ad_budget_entry()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  decision puzivo.ad_direct_decisions%ROWTYPE;
  amount_value bigint := NEW.amount_milli_minor;
  reserved_change bigint := CASE WHEN NEW.kind = 'reserve' THEN amount_value ELSE -amount_value END;
  spent_change bigint := CASE WHEN NEW.kind = 'settle' THEN amount_value ELSE 0 END;
BEGIN
  SELECT * INTO STRICT decision FROM puzivo.ad_direct_decisions WHERE id = NEW.decision_id;
  IF NEW.kind = 'reserve' THEN
    PERFORM 1 FROM puzivo.ad_delivery_settings WHERE singleton AND enabled FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ad accounting reservations are disabled' USING ERRCODE = '23514'; END IF;
  END IF;

  UPDATE puzivo.ad_campaigns AS c SET
    reserved_milli_minor = c.reserved_milli_minor + reserved_change,
    spent_milli_minor = c.spent_milli_minor + spent_change
  WHERE c.id = decision.campaign_id AND CASE WHEN NEW.kind = 'reserve' THEN
    c.state = 'active' AND c.starts_at <= clock_timestamp() AND c.ends_at > clock_timestamp()
    AND amount_value <= c.total_milli_minor - c.spent_milli_minor - c.reserved_milli_minor
  ELSE c.reserved_milli_minor >= amount_value END;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campaign lifetime budget cannot apply the ledger entry' USING ERRCODE = '23514'; END IF;

  UPDATE puzivo.ad_daily_balances AS d SET
    reserved_milli_minor = d.reserved_milli_minor + reserved_change,
    spent_milli_minor = d.spent_milli_minor + spent_change
  FROM puzivo.ad_campaigns AS c WHERE c.id = decision.campaign_id AND d.campaign_id = c.id AND d.budget_day = decision.budget_day
  AND CASE WHEN NEW.kind = 'reserve' THEN
    amount_value <= least(c.daily_milli_minor, d.budget_milli_minor) - d.spent_milli_minor - d.reserved_milli_minor
  ELSE d.reserved_milli_minor >= amount_value END;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campaign daily budget cannot apply the ledger entry' USING ERRCODE = '23514'; END IF;
  RETURN NULL;
END;
$$;

-- An ignored duplicate never reaches this trigger. Both balance updates and
-- the new ledger row commit in the same transaction.
CREATE TRIGGER ad_budget_entry_balances AFTER INSERT ON puzivo.ad_budget_ledger
  FOR EACH ROW EXECUTE FUNCTION puzivo.apply_ad_budget_entry();

CREATE FUNCTION puzivo.validate_ad_event_window()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM puzivo.ad_direct_decisions WHERE id = NEW.decision_id
    AND reserved_at <= NEW.verified_at AND expires_at > NEW.verified_at FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Verified event is outside the advertising decision window' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ad_direct_events_window BEFORE INSERT ON puzivo.ad_direct_events
  FOR EACH ROW EXECUTE FUNCTION puzivo.validate_ad_event_window();

CREATE FUNCTION puzivo.protect_ad_budget_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Direct advertising accounting history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER ad_budget_ledger_immutable BEFORE UPDATE OR DELETE ON puzivo.ad_budget_ledger
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_ad_budget_history();
CREATE TRIGGER ad_direct_events_immutable BEFORE UPDATE OR DELETE ON puzivo.ad_direct_events
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_ad_budget_history();

CREATE FUNCTION puzivo.protect_ad_decision_snapshot()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF ROW(NEW.id, NEW.campaign_id, NEW.creative_id, NEW.opportunity_id, NEW.geo_version, NEW.country,
         NEW.placement, NEW.currency, NEW.billing_model, NEW.price_minor, NEW.token_digest, NEW.reserved_at, NEW.expires_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.campaign_id, OLD.creative_id, OLD.opportunity_id, OLD.geo_version, OLD.country,
         OLD.placement, OLD.currency, OLD.billing_model, OLD.price_minor, OLD.token_digest, OLD.reserved_at, OLD.expires_at)
     OR (NEW.player_id IS NOT NULL AND NEW.player_id IS DISTINCT FROM OLD.player_id)
    THEN RAISE EXCEPTION 'Direct advertising decision snapshot is immutable' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ad_direct_decisions_immutable BEFORE UPDATE ON puzivo.ad_direct_decisions
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_ad_decision_snapshot();

ALTER TABLE puzivo.ad_daily_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_direct_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_direct_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_budget_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.ad_daily_balances, puzivo.ad_direct_decisions, puzivo.ad_direct_events, puzivo.ad_budget_ledger
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.apply_ad_budget_entry(), puzivo.validate_ad_event_window(),
  puzivo.protect_ad_budget_history(), puzivo.protect_ad_decision_snapshot()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
