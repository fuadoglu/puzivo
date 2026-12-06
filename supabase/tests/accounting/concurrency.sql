CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS dblink WITH SCHEMA extensions;
SET search_path = public, extensions, pg_catalog;
\ir /tmp/puzivo-ad-accounting-seed.sql
UPDATE puzivo.ad_delivery_settings SET enabled = true;

CREATE FUNCTION puzivo.accounting_race_fixture(decision_key uuid, hold_transaction boolean)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO puzivo.ad_direct_decisions(id,campaign_id,creative_id,opportunity_id,geo_version,country,placement,
    currency,billing_model,price_minor,token_digest,reserved_at,expires_at)
  SELECT decision_key, c.id, 'af090000-0000-4000-8000-000000000004', gen_random_uuid(), c.geo_version, 'AZ', 'next_level',
    c.currency, c.billing_model, c.price_minor, sha256(convert_to(decision_key::text,'UTF8')),
    d.budget_day::timestamp AT TIME ZONE 'UTC', (d.budget_day + 1)::timestamp AT TIME ZONE 'UTC'
  FROM puzivo.ad_campaigns AS c JOIN puzivo.ad_daily_balances AS d ON d.campaign_id = c.id
  WHERE c.id = 'af090000-0000-4000-8000-000000000002';
  INSERT INTO puzivo.ad_budget_ledger(decision_id,kind,billing_model,amount_milli_minor) VALUES (decision_key,'reserve','cpm',667);
  IF hold_transaction THEN PERFORM pg_advisory_xact_lock(9135401); END IF;
  RETURN 'reserved';
EXCEPTION WHEN check_violation THEN
  RETURN SQLERRM;
END;
$$;
GRANT EXECUTE ON FUNCTION puzivo.accounting_race_fixture(uuid,boolean) TO postgres;

SELECT pg_advisory_lock(9135401) IS NOT NULL AS lock_acquired \gset
SELECT dblink_connect('holder', 'dbname=postgres user=postgres application_name=puzivo-accounting-holder') AS holder \gset
SELECT dblink_connect('contender', 'dbname=postgres user=postgres application_name=puzivo-accounting-contender') AS contender \gset
SELECT dblink_send_query('holder', $$SELECT puzivo.accounting_race_fixture('af090000-0000-4000-8000-000000000005', true)$$) AS holder_sent \gset
DO $$
DECLARE
  outcome text;
BEGIN
  FOR attempt IN 1..100 LOOP
    PERFORM pg_stat_clear_snapshot();
    EXIT WHEN EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'puzivo-accounting-holder' AND lower(wait_event) = 'advisory');
    IF dblink_is_busy('holder') = 0 THEN
      SELECT value INTO outcome FROM dblink_get_result('holder', false) AS result(value text);
      RAISE EXCEPTION 'Reservation holder finished before the race: %', COALESCE(outcome, dblink_error_message('holder'));
    END IF;
    IF attempt = 100 THEN RAISE EXCEPTION 'Reservation holder did not reach the race barrier'; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END;
$$;
SELECT dblink_send_query('contender', $$SELECT puzivo.accounting_race_fixture('af090000-0000-4000-8000-000000000006', false)$$) AS contender_sent \gset
DO $$
BEGIN
  FOR attempt IN 1..100 LOOP
    PERFORM pg_stat_clear_snapshot();
    EXIT WHEN EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'puzivo-accounting-contender' AND wait_event_type = 'Lock');
    IF attempt = 100 THEN RAISE EXCEPTION 'Reservation contender did not overlap the holder'; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END;
$$;
SELECT pg_advisory_unlock(9135401) AS lock_released \gset

SELECT plan(7);
SELECT is((SELECT value FROM dblink_get_result('holder') AS result(value text)), 'reserved', 'first concurrent transaction reserves the budget');
SELECT is((SELECT value FROM dblink_get_result('contender') AS result(value text)),
  'Campaign daily budget cannot apply the ledger entry', 'second concurrent transaction cannot overspend the day');
SELECT is((SELECT count(*) FROM puzivo.ad_direct_decisions WHERE campaign_id = :'campaign'), 1::bigint, 'failed concurrent reservation leaves no orphan');
SELECT is((SELECT reserved_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), 667::bigint, 'one reservation reaches the lifetime balance');
SELECT is((SELECT reserved_milli_minor FROM puzivo.ad_daily_balances WHERE campaign_id = :'campaign'), 667::bigint, 'one reservation reaches the daily balance');
UPDATE puzivo.ad_delivery_settings SET enabled = false;
INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES ('af090000-0000-4000-8000-000000000005', 'release', 'cpm', 667);
SELECT is((SELECT reserved_milli_minor || ':' || spent_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), '0:0', 'a release restores lifetime capacity during shutdown');
SELECT is((SELECT reserved_milli_minor || ':' || spent_milli_minor FROM puzivo.ad_daily_balances WHERE campaign_id = :'campaign'), '0:0', 'a release restores daily capacity during shutdown');
SELECT * FROM finish(true);
SELECT dblink_disconnect('holder') AS holder_closed \gset
SELECT dblink_disconnect('contender') AS contender_closed \gset
DROP FUNCTION puzivo.accounting_race_fixture(uuid,boolean);
