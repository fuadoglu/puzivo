BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SET LOCAL TIME ZONE 'Pacific/Auckland';
SELECT plan(30);

\ir /tmp/puzivo-ad-accounting-seed.sql
\set first 'af090000-0000-4000-8000-000000000005'
\set second 'af090000-0000-4000-8000-000000000006'
INSERT INTO puzivo.ad_direct_decisions(id,campaign_id,creative_id,opportunity_id,geo_version,country,placement,
  currency,billing_model,price_minor,token_digest,reserved_at,expires_at)
SELECT d.id, c.id, :'creative', gen_random_uuid(), c.geo_version, 'AZ', 'next_level', c.currency, c.billing_model,
  c.price_minor, sha256(convert_to(d.id::text,'UTF8')), now(), now() + interval '10 minutes'
FROM puzivo.ad_campaigns AS c CROSS JOIN (VALUES (:'first'::uuid), (:'second'::uuid)) AS d(id) WHERE c.id = :'campaign';

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
  ('ad_daily_balances','ad_direct_decisions','ad_direct_events','ad_budget_ledger') AND relrowsecurity), 4::bigint, 'accounting tables require RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_budget_ledger','INSERT'), 'players cannot reserve or spend');
SELECT ok(NOT has_table_privilege('anon','puzivo.ad_direct_events','SELECT'), 'public roles cannot read direct events');
SELECT is((SELECT amount_milli_minor FROM puzivo.ad_direct_decisions WHERE id = :'first'), 667::bigint, 'CPM retains fractional minor units');
SELECT is((SELECT budget_day FROM puzivo.ad_direct_decisions WHERE id = :'first'), (now() AT TIME ZONE 'UTC')::date, 'budget days use UTC');
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 667)', :'first','reserve','cpm'), '23514', 'Ad accounting reservations are disabled', 'disabled gate stops new reservations');

UPDATE puzivo.ad_delivery_settings SET enabled = true;
INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (:'first', 'reserve', 'cpm', 667);
INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (:'first', 'reserve', 'cpm', 667) ON CONFLICT DO NOTHING;
SELECT is((SELECT reserved_milli_minor FROM puzivo.ad_daily_balances WHERE campaign_id = :'campaign'), 667::bigint, 'a duplicate does not reserve again for the day');
SELECT is((SELECT reserved_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), 667::bigint, 'a duplicate does not reserve again for the lifetime');
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 667)', :'second','reserve','cpm'), '23514', 'Campaign daily budget cannot apply the ledger entry', 'the daily budget prevents overspending');
SELECT is((SELECT reserved_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), 667::bigint, 'failed daily reservation rolls back the lifetime counter');
SELECT is((SELECT count(*) FROM puzivo.ad_budget_ledger WHERE decision_id = :'second'), 0::bigint, 'failed daily reservation rolls back the ledger row');
UPDATE puzivo.ad_campaigns SET total_milli_minor = 1000 WHERE id = :'campaign';
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 667)', :'second','reserve','cpm'), '23514', 'Campaign lifetime budget cannot apply the ledger entry', 'the lifetime budget prevents overspending');
SELECT throws_ok('SET CONSTRAINTS puzivo.ad_decision_requires_reservation IMMEDIATE', '23503', NULL, 'an unreserved decision cannot commit');
DELETE FROM puzivo.ad_direct_decisions WHERE id = :'second';

SELECT throws_ok(format('INSERT INTO puzivo.ad_direct_events(decision_id, event_type, id)
  VALUES (%L, %L, gen_random_uuid())', :'first','click'), '23503', NULL, 'clicks require a served event');
SELECT throws_ok(format('INSERT INTO puzivo.ad_direct_events(decision_id,event_type,id,verified_at)
  VALUES (%L, %L, gen_random_uuid(), now() + interval ''1 day'')', :'first','served'),
  '23514', NULL, 'verified events cannot arrive after decision expiry');
INSERT INTO puzivo.ad_direct_events(decision_id, event_type, id) VALUES
  (:'first', 'served', gen_random_uuid()), (:'first', 'click', gen_random_uuid());
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 667)', :'first','settle','cpm'), '23503', NULL, 'CPM cannot settle from a click');
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 500)', :'first','settle','cpm'), '23503', NULL, 'changing the exact charge is rejected');
INSERT INTO puzivo.ad_direct_events(decision_id, event_type, id) VALUES (:'first', 'viewable', gen_random_uuid());
INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (:'first', 'settle', 'cpm', 667);
SELECT is((SELECT reserved_milli_minor || ':' || spent_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), '0:667', 'settlement moves lifetime reserve into spend');
SELECT is((SELECT reserved_milli_minor || ':' || spent_milli_minor FROM puzivo.ad_daily_balances WHERE campaign_id = :'campaign'), '0:667', 'settlement moves daily reserve into spend');
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id, kind, billing_model, amount_milli_minor)
  VALUES (%L, %L, %L, 667)', :'first','release','cpm'), '23505', NULL, 'there is at most one terminal entry');
SELECT throws_ok(format('UPDATE puzivo.ad_budget_ledger SET recorded_at = clock_timestamp() WHERE decision_id = %L', :'first'),
  '23514', NULL, 'ledger rows are immutable');
SELECT throws_ok(format('DELETE FROM puzivo.ad_direct_events WHERE decision_id = %L', :'first'),
  '23514', NULL, 'verified event history is immutable');
SELECT throws_ok(format('UPDATE puzivo.ad_direct_decisions SET country = %L WHERE id = %L', 'US', :'first'),
  '23514', NULL, 'geography is frozen with the decision');
SELECT lives_ok('SET CONSTRAINTS puzivo.ad_decision_requires_reservation IMMEDIATE', 'the now-settled decision still has a valid reservation');
SELECT is((SELECT count(*) FROM puzivo.ad_budget_ledger WHERE decision_id = :'first'), 2::bigint, 'ledger contains one reserve and one settlement');
SELECT ok(NOT (SELECT enabled FROM puzivo.private_sharing_settings WHERE singleton), 'accounting cannot enable photo sharing');

\set cpc_campaign 'af090000-0000-4000-8000-000000000007'
\set cpc_creative 'af090000-0000-4000-8000-000000000008'
\set cpc_decision 'af090000-0000-4000-8000-000000000009'
INSERT INTO puzivo.ad_campaigns(id, advertiser_id, name, starts_at, ends_at, geo_version, currency, currency_minor_unit,
  billing_model, price_minor, total_milli_minor, daily_milli_minor, placements, priority, frequency_cap)
SELECT :'cpc_campaign', advertiser_id, 'CPC fixture', starts_at, ends_at, geo_version, currency, currency_minor_unit,
  'cpc', 7, 10000, 7000, placements, priority, frequency_cap FROM puzivo.ad_campaigns WHERE id = :'campaign';
INSERT INTO puzivo.ad_creative_revisions(id, campaign_id, advertiser_id, media_variant_id, revision, locale)
VALUES (:'cpc_creative', :'cpc_campaign', :'advertiser', :'media', 1, 'en');
UPDATE puzivo.ad_campaigns SET state = 'active' WHERE id = :'cpc_campaign';
INSERT INTO puzivo.ad_daily_balances (campaign_id, budget_day, budget_milli_minor)
VALUES (:'cpc_campaign', (now() AT TIME ZONE 'UTC')::date, 7000);
SET CONSTRAINTS puzivo.ad_decision_requires_reservation DEFERRED;
INSERT INTO puzivo.ad_direct_decisions(id,campaign_id,creative_id,opportunity_id,geo_version,country,placement,
  currency,billing_model,price_minor,token_digest,reserved_at,expires_at)
SELECT :'cpc_decision', id, :'cpc_creative', gen_random_uuid(), geo_version, 'AZ', 'next_level', currency, billing_model,
  price_minor, sha256(convert_to('cpc-test','UTF8')), now(), now() + interval '10 minutes' FROM puzivo.ad_campaigns WHERE id = :'cpc_campaign';
SELECT is((SELECT amount_milli_minor FROM puzivo.ad_direct_decisions WHERE id = :'cpc_decision'), 7000::bigint, 'CPC uses one thousand units per minor currency unit');
INSERT INTO puzivo.ad_budget_ledger(decision_id,kind,billing_model,amount_milli_minor) VALUES (:'cpc_decision','reserve','cpc',7000);
INSERT INTO puzivo.ad_direct_events(decision_id,event_type,id) VALUES (:'cpc_decision','served',gen_random_uuid()), (:'cpc_decision','viewable',gen_random_uuid());
SELECT throws_ok(format('INSERT INTO puzivo.ad_budget_ledger(decision_id,kind,billing_model,amount_milli_minor) VALUES (%L,%L,%L,7000)',
  :'cpc_decision','settle','cpc'), '23503', NULL, 'CPC cannot bill for viewability alone');
INSERT INTO puzivo.ad_direct_events(decision_id,event_type,id) VALUES (:'cpc_decision','click',gen_random_uuid());
INSERT INTO puzivo.ad_budget_ledger(decision_id,kind,billing_model,amount_milli_minor) VALUES (:'cpc_decision','settle','cpc',7000);
SELECT is((SELECT reserved_milli_minor || ':' || spent_milli_minor FROM puzivo.ad_campaigns WHERE id = :'cpc_campaign'), '0:7000', 'a verified click posts exactly the frozen CPC charge');
SELECT lives_ok('SET CONSTRAINTS puzivo.ad_decision_requires_reservation IMMEDIATE', 'both billing models require a durable reservation');
SELECT * FROM finish(true);
ROLLBACK;
