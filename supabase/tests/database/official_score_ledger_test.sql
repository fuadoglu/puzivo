BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(14);

\set player 'af120000-0000-4000-8000-000000000001'
\set actor 'af120000-0000-4000-8000-000000000002'
\set asset 'af120000-0000-4000-8000-000000000003'
\set puzzle 'af120000-0000-4000-8000-000000000004'
\set challenge 'af120000-0000-4000-8000-000000000005'
\set session 'af120000-0000-4000-8000-000000000006'
\set result 'af120000-0000-4000-8000-000000000007'
\set event 'af120000-0000-4000-8000-000000000008'

INSERT INTO auth.users(id) VALUES (:'player'), (:'actor');
INSERT INTO puzivo.profiles(id) VALUES (:'player'), (:'actor');
INSERT INTO puzivo.catalog_revisions(asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at)
VALUES (:'asset',1,repeat('a',64),960,1440,'https://example.test/fixture','fixture','fixture',true,'published','2026-01-01T00:00:00Z');
INSERT INTO puzivo.official_puzzles VALUES (:'puzzle', :'asset', 1, '2x3', 19, 'xorshift32-fy-v1','ranked-v1');
INSERT INTO puzivo.official_challenges(id,puzzle_id,starts_at,ends_at,reference_ms,state)
VALUES (:'challenge', :'puzzle', '2026-01-02T00:00:00Z','2026-01-03T00:00:00Z',5000,'published');
INSERT INTO puzivo.official_sessions(id,player_id,challenge_id,nonce_hash,started_at,expires_at)
VALUES (:'session', :'player', :'challenge', repeat('1',64), '2026-01-02T01:00:00Z','2026-01-02T01:10:00Z');
INSERT INTO puzivo.official_results(id,session_id,status) VALUES (:'result', :'session','pending');

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
  ('official_score_ledger','official_score_totals') AND relrowsecurity), 2::bigint, 'score relations enable RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.official_score_ledger','INSERT'), 'player role cannot edit scores');
SELECT is((SELECT count(*) FROM puzivo.official_score_ledger WHERE result_id = :'result'), 0::bigint, 'pending results award no points');
SELECT throws_ok(format('INSERT INTO puzivo.official_score_ledger(event_id,result_id,event_type,points_delta) VALUES (%L,%L,%L,700)',
  :'result', :'result', 'award'), '23514', NULL, 'an unaccepted result cannot be awarded manually');
UPDATE puzivo.official_results SET status = 'accepted',elapsed_ms = 7000,points = 714,transposition_cost = 8 WHERE id = :'result';
SELECT is((SELECT points FROM puzivo.official_score_totals WHERE result_id = :'result'), 714, 'acceptance posts the official award');
SELECT throws_ok(format('UPDATE puzivo.official_results SET points = 999 WHERE id = %L', :'result'),
  '23514', NULL, 'accepted points cannot be edited directly');
SELECT throws_ok(format('INSERT INTO puzivo.official_score_ledger(event_id,result_id,event_type,points_delta,reason) VALUES (%L,%L,%L,-4,%L)',
  :'event', :'result','correction','fixture'), '23514', NULL, 'correction requires an accountable actor');
SELECT throws_ok(format('INSERT INTO puzivo.official_score_ledger(event_id,result_id,event_type,points_delta,actor_id,reason) VALUES (%L,%L,%L,400,%L,%L)',
  :'event', :'result','correction',:'actor','fixture'), '23514', NULL, 'correction cannot exceed the score range');
INSERT INTO puzivo.official_score_ledger(event_id,result_id,event_type,points_delta,actor_id,reason) VALUES (:'event', :'result','correction',-14,:'actor','Fixture review');
INSERT INTO puzivo.official_score_ledger(event_id,result_id,event_type,points_delta,actor_id,reason) VALUES (:'event', :'result','correction',-14,:'actor','Fixture review') ON CONFLICT DO NOTHING;
SELECT is((SELECT points FROM puzivo.official_score_totals WHERE result_id = :'result'), 700, 'a repeated correction contributes only once');
SELECT is((SELECT points FROM puzivo.official_results WHERE id = :'result'), 714, 'the original result survives correction');
SELECT throws_ok(format('DELETE FROM puzivo.official_score_ledger WHERE event_id = %L', :'event'), '23514', NULL, 'score history is append-only');
SELECT throws_ok(format('UPDATE puzivo.official_score_ledger SET actor_id = NULL WHERE event_id = %L', :'event'), '23514', NULL, 'active attribution cannot be erased');
DELETE FROM puzivo.profiles WHERE id = :'actor';
SELECT is((SELECT actor_id FROM puzivo.official_score_ledger WHERE event_id = :'event'), NULL::uuid, 'account deletion clears the actor link');
SELECT is((SELECT sum(points_delta) FROM puzivo.official_score_ledger WHERE result_id = :'result'), 700::bigint, 'audit history reconciles to effective score');
SELECT * FROM finish(true);
ROLLBACK;
