BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = extensions, pg_catalog;
SELECT plan(26);

INSERT INTO auth.users (id, email) VALUES
('aaaa0002-0000-4000-8000-000000000001', 'discovery-first@example.test'),
('aaaa0002-0000-4000-8000-000000000002', 'discovery-second@example.test'),
('aaaa0002-0000-4000-8000-000000000003', 'discovery-deleting@example.test');
INSERT INTO puzivo.profiles (id, access_state) VALUES
('aaaa0002-0000-4000-8000-000000000001', 'active'),
('aaaa0002-0000-4000-8000-000000000002', 'active'),
('aaaa0002-0000-4000-8000-000000000003', 'deleting');

INSERT INTO puzivo.catalog_revisions(asset_id, version, sha256, width, height, source_url, license_key, credit, worldwide, state, published_at, rights_expires_at) VALUES
('aaaa0002-0000-4000-8000-000000000010', 1, repeat('a',64), 960, 1440, 'https://example.test/photo', 'fixture', 'fixture', true, 'published', now()-interval '2 days', NULL),
('aaaa0002-0000-4000-8000-000000000011', 1, repeat('b',64), 960, 1440, 'https://example.test/photo', 'fixture', 'fixture', true, 'published', now()-interval '2 days', now()-interval '1 day');
INSERT INTO puzivo.official_puzzles VALUES
('aaaa0002-0000-4000-8000-000000000020', 'aaaa0002-0000-4000-8000-000000000010',1,'2x3',17,'xorshift32-fy-v1','ranked-v1'),
('aaaa0002-0000-4000-8000-000000000021', 'aaaa0002-0000-4000-8000-000000000011',1,'2x3',18,'xorshift32-fy-v1','ranked-v1');
INSERT INTO puzivo.official_challenges (id,puzzle_id,starts_at,ends_at,reference_ms,state)
SELECT id::uuid,puzzle_id::uuid,starts_at,ends_at,3500,state FROM (VALUES
('aaaa0002-0000-4000-8000-000000000030','aaaa0002-0000-4000-8000-000000000020',now()-interval '1 hour',now()+interval '1 hour','published'),
('aaaa0002-0000-4000-8000-000000000031','aaaa0002-0000-4000-8000-000000000020',now()-interval '1 hour',now()+interval '1 hour','published'),
('aaaa0002-0000-4000-8000-000000000032','aaaa0002-0000-4000-8000-000000000020',now()-interval '2 hours',now()-interval '1 hour','published'),
('aaaa0002-0000-4000-8000-000000000033','aaaa0002-0000-4000-8000-000000000020',now()-interval '1 hour',now()+interval '1 hour','draft'),
('aaaa0002-0000-4000-8000-000000000034','aaaa0002-0000-4000-8000-000000000020',now()+interval '1 hour',now()+interval '2 hours','published'),
('aaaa0002-0000-4000-8000-000000000035','aaaa0002-0000-4000-8000-000000000020',now()-interval '1 hour',now()+interval '1 hour','cancelled'),
('aaaa0002-0000-4000-8000-000000000036','aaaa0002-0000-4000-8000-000000000021',now()-interval '1 hour',now()+interval '1 hour','published')
) AS fixtures(id,puzzle_id,starts_at,ends_at,state);
INSERT INTO puzivo.official_sessions VALUES
('aaaa0002-0000-4000-8000-000000000040','aaaa0002-0000-4000-8000-000000000001','aaaa0002-0000-4000-8000-000000000030',repeat('a',64),now(),now()+interval '10 minutes','AZ','m49-2026-12-04'),
('aaaa0002-0000-4000-8000-000000000041','aaaa0002-0000-4000-8000-000000000002','aaaa0002-0000-4000-8000-000000000030',repeat('b',64),now(),now()+interval '10 minutes',NULL,NULL);
INSERT INTO puzivo.official_results(id,session_id,status,elapsed_ms,points,transposition_cost) VALUES
('aaaa0002-0000-4000-8000-000000000050','aaaa0002-0000-4000-8000-000000000040','accepted',5200,650,7),
('aaaa0002-0000-4000-8000-000000000051','aaaa0002-0000-4000-8000-000000000041','pending',NULL,NULL,NULL);

SELECT throws_ok($$UPDATE puzivo.official_puzzles SET seed = 2$$, '23514', NULL, 'official puzzles freeze the seed');
SELECT throws_ok($$UPDATE puzivo.official_challenges SET ends_at = ends_at + interval '1 hour' WHERE state='published'$$,
  '23514', NULL, 'published schedules stay fixed');
SELECT throws_ok($$UPDATE puzivo.official_challenges SET state='draft' WHERE state='published'$$, '23514', NULL, 'published schedules cannot revert to draft');
SELECT throws_ok($$UPDATE puzivo.official_challenges SET state='published' WHERE state='cancelled'$$,
  '23514', NULL, 'cancelled schedules cannot reactivate');
SELECT throws_ok($$INSERT INTO puzivo.official_sessions SELECT gen_random_uuid(),player_id,challenge_id,repeat('c',64),
  started_at,expires_at,NULL,NULL FROM puzivo.official_sessions LIMIT 1$$,
  '23505', NULL, 'one official attempt per player and challenge');
SELECT throws_ok($$INSERT INTO puzivo.official_sessions VALUES(gen_random_uuid(),
  'aaaa0002-0000-4000-8000-000000000001','aaaa0002-0000-4000-8000-000000000031',repeat('e',64),now(),now()+interval '2 hours',NULL,NULL)$$,
  '23514', NULL, 'session cannot extend past the challenge end');
SELECT throws_ok($$INSERT INTO puzivo.official_sessions VALUES(gen_random_uuid(),
  'aaaa0002-0000-4000-8000-000000000001','aaaa0002-0000-4000-8000-000000000031',repeat('f',64),now(),now()+interval '10 minutes','ZZ','m49-2026-12-04')$$,
  '23503', NULL, 'ranked geography must come from an actual snapshot');
SELECT throws_ok($$UPDATE puzivo.official_sessions SET ranking_country = 'US' WHERE ranking_country = 'AZ'$$,
  '23514', NULL, 'issued ranking country is frozen');
SELECT throws_ok($$INSERT INTO puzivo.official_results(id,session_id,status)
  VALUES(gen_random_uuid(),'aaaa0002-0000-4000-8000-000000000040','pending')$$,
  '23505', NULL, 'one result per session');
SELECT throws_ok($$UPDATE puzivo.official_results SET status='accepted' WHERE status='pending'$$,
  '23514', NULL, 'accepted results require metrics');
SELECT throws_ok($$UPDATE puzivo.official_results SET points=30 WHERE status='pending'$$,
  '23514', NULL, 'non-accepted results cannot store public points');

SELECT ok(NOT has_table_privilege('anon','public.puzivo_challenges_self','SELECT'), 'unauthenticated clients cannot discover challenges');
SELECT ok(NOT has_table_privilege('anon','public.puzivo_session_results_self','SELECT'), 'unauthenticated clients cannot read results');
SELECT ok(NOT has_column_privilege('authenticated','puzivo.official_sessions','nonce_hash','SELECT'), 'authenticated role never reads nonce hashes');
SELECT ok(NOT has_column_privilege('authenticated','puzivo.official_puzzles','seed','SELECT'), 'discovery never leaks challenge seeds');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.official_results','INSERT'), 'score submission is unavailable to client roles');
SELECT ok((SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN
 ('puzivo.official_sessions'::regclass,'puzivo.official_results'::regclass,'puzivo.official_challenges'::regclass,'puzivo.official_puzzles'::regclass)),
 'official competition relations enable RLS');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"aaaa0002-0000-4000-8000-000000000001","is_anonymous":true}';
SELECT results_eq(
  $$SELECT id::text,status FROM public.puzivo_challenges_self ORDER BY id$$,
  $$VALUES ('aaaa0002-0000-4000-8000-000000000030','completed'),('aaaa0002-0000-4000-8000-000000000031','available'),('aaaa0002-0000-4000-8000-000000000032','expired')$$,
  'discovery hides drafts, future, cancelled and rights-expired photos');
SELECT results_eq(
  $$SELECT id::text,"elapsedMs",points FROM public.puzivo_session_results_self$$,
  $$VALUES ('aaaa0002-0000-4000-8000-000000000050'::text,5200,650)$$,
  'player reads only their own accepted record');
SELECT is((SELECT count(*) FROM public.puzivo_session_results_self
  WHERE "sessionId" = 'aaaa0002-0000-4000-8000-000000000041'), 0::bigint, 'owner cannot access a different session');
SELECT throws_ok($$SELECT * FROM puzivo.official_results$$, '42501', NULL, 'internal scores cannot be queried directly');
SET LOCAL "request.jwt.claims" = '{"sub":"aaaa0002-0000-4000-8000-000000000002","is_anonymous":false}';
SELECT is((SELECT status FROM public.puzivo_challenges_self WHERE id='aaaa0002-0000-4000-8000-000000000030'),
  'attempted', 'another player sees only their own attempt state');
SELECT results_eq($$SELECT status,"elapsedMs",points FROM public.puzivo_session_results_self$$,
  $$VALUES ('pending'::text,NULL::integer,NULL::integer)$$,'pending results expose no metrics');
SET LOCAL "request.jwt.claims" = '{"sub":"aaaa0002-0000-4000-8000-000000000003","is_anonymous":false}';
SELECT is((SELECT count(*) FROM public.puzivo_challenges_self),0::bigint,'deleting profiles see no challenges');
RESET ROLE;
UPDATE puzivo.official_challenges SET state='cancelled' WHERE id='aaaa0002-0000-4000-8000-000000000030';
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"aaaa0002-0000-4000-8000-000000000001","is_anonymous":true}';
SELECT is((SELECT count(*) FROM public.puzivo_challenges_self WHERE id='aaaa0002-0000-4000-8000-000000000030'),
  0::bigint, 'cancellation removes a challenge from discovery');
SELECT is((SELECT count(*) FROM public.puzivo_session_results_self),1::bigint,'existing owner result survives cancellation');
RESET ROLE;

SELECT * FROM finish(true);
ROLLBACK;
