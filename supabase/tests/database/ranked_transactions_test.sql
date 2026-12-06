BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(13);

\set actor 'af150000-0000-4000-8000-000000000001'
\set other 'af150000-0000-4000-8000-000000000002'
\set asset 'af150000-0000-4000-8000-000000000003'
\set puzzle 'af150000-0000-4000-8000-000000000004'
\set challenge 'af150000-0000-4000-8000-000000000005'
INSERT INTO auth.users(id) VALUES (:'actor'), (:'other');
INSERT INTO puzivo.profiles(id, ranking_country) VALUES (:'actor','AZ'), (:'other',NULL);
INSERT INTO puzivo.catalog_revisions(asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at)
VALUES (:'asset',1,repeat('a',64),960,1440,'https://example.test/ranked','fixture','fixture',true,'published',now()-interval '1 hour');
INSERT INTO puzivo.official_puzzles VALUES (:'puzzle', :'asset', 1, '2x3', 19, 'xorshift32-fy-v1', 'ranked-v1');
INSERT INTO puzivo.official_challenges(id,puzzle_id,starts_at,ends_at,reference_ms,state)
VALUES (:'challenge', :'puzzle', now()-interval '1 hour',now()+interval '1 hour',5000,'published');

SELECT ok(NOT has_function_privilege('authenticated','public.puzivo_official_transaction(text,uuid,uuid,text,text,text,integer,integer)','EXECUTE'),
  'player role cannot call the trusted result transaction');
SELECT ok(NOT has_table_privilege('service_role','puzivo.official_submissions','INSERT'), 'backend uses the selected RPC instead of direct writes');
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
  ('official_play_settings','official_submissions','official_request_limits') AND relrowsecurity), 3::bigint, 'all ranked transaction storage enables RLS');

SET LOCAL ROLE service_role;
SELECT is(public.puzivo_official_transaction('start', :'actor', :'challenge', repeat('1',64), repeat('2',64), NULL,NULL,NULL) ->> 'status',
  '503', 'ranked play defaults to disabled');
RESET ROLE;
UPDATE puzivo.official_play_settings SET enabled = true;
SET LOCAL ROLE service_role;
SELECT public.puzivo_official_transaction('start', :'actor', :'challenge', repeat('1',64), repeat('2',64), NULL,NULL,NULL)
  -> 'body' ->> 'id' AS session \gset
SELECT is(public.puzivo_official_transaction('start', :'actor', :'challenge', repeat('1',64), repeat('2',64), NULL,NULL,NULL)
  -> 'body' ->> 'id', :'session', 'same request key returns the same issued session');
SELECT is(public.puzivo_official_transaction('start', :'actor', :'challenge', repeat('3',64), repeat('2',64), NULL,NULL,NULL) ->> 'status',
  '409', 'a different key cannot create a second attempt');
SELECT is(public.puzivo_official_transaction('inspect', :'other', :'session', repeat('4',64), repeat('2',64), repeat('5',64),NULL,NULL) ->> 'status',
  '404', 'the owning actor is required for replay context');
SELECT is(public.puzivo_official_transaction('inspect', :'actor', :'session', repeat('4',64), repeat('6',64), repeat('5',64),NULL,NULL) ->> 'status',
  '409', 'replay context requires the session nonce digest');
SELECT is(public.puzivo_official_transaction('submit', :'actor', :'session', repeat('4',64), repeat('2',64), repeat('5',64),1200000,1) ->> 'status',
  '400', 'reported completion must be within server time');
SELECT pg_sleep(0.02);
SELECT public.puzivo_official_transaction('submit', :'actor', :'session', repeat('4',64), repeat('2',64), repeat('5',64),1,1)
  -> 'body' ->> 'id' AS result \gset
SELECT is(public.puzivo_official_transaction('submit', :'actor', :'session', repeat('4',64), repeat('2',64), repeat('5',64),1,1)
  -> 'body' ->> 'id', :'result', 'matching receipt survives a replay');
SELECT is(public.puzivo_official_transaction('submit', :'actor', :'session', repeat('4',64), repeat('2',64), repeat('6',64),1,1) ->> 'status',
  '409', 'a used receipt cannot acknowledge a different replay');
RESET ROLE;
SELECT is((SELECT ranking_country FROM puzivo.official_sessions WHERE id = :'session'), 'AZ', 'issued session freezes validated ranking country');
SELECT is((SELECT count(*) FROM puzivo.official_score_ledger WHERE result_id = :'result'), 1::bigint, 'a committed result receives exactly one ledger award');
SELECT * FROM finish(true);
ROLLBACK;
