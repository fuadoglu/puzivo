BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(22);

\set owner 'af040000-0000-4000-8000-000000000001'
\set peer 'af040000-0000-4000-8000-000000000002'
\set outsider 'af040000-0000-4000-8000-000000000003'
\set league 'af040000-0000-4000-8000-000000000004'
\set owner_member 'af040000-0000-4000-8000-000000000005'
\set peer_member 'af040000-0000-4000-8000-000000000006'
\set media 'af040000-0000-4000-8000-000000000007'
\set hidden 'af040000-0000-4000-8000-000000000008'
\set puzzle 'af040000-0000-4000-8000-000000000009'
\set challenge 'af040000-0000-4000-8000-000000000010'
\set session 'af040000-0000-4000-8000-000000000011'
\set result 'af040000-0000-4000-8000-000000000012'
\set expired 'af040000-0000-4000-8000-000000000013'
\set restricted 'af040000-0000-4000-8000-000000000014'

INSERT INTO auth.users(id) VALUES (:'owner'), (:'peer'), (:'outsider');
INSERT INTO puzivo.profiles(id) VALUES (:'owner'), (:'peer'), (:'outsider');
INSERT INTO puzivo.leagues(id, owner_id, name, cadence) VALUES (:'league', :'owner', 'Reporting fixture', 'weekly');
INSERT INTO puzivo.league_members(id, league_id, player_id, role) VALUES
  (:'owner_member', :'league', :'owner', 'owner'), (:'peer_member', :'league', :'peer', 'member');
INSERT INTO puzivo.catalog_revisions(asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at,rights_expires_at) VALUES
  (:'media',1,repeat('a',64),960,1440,'https://example.test/media','fixture','fixture',true,'published',now() - interval '1 day',NULL),
  (:'hidden',1,repeat('b',64),960,1440,'https://example.test/hidden','fixture','fixture',false,'draft',NULL,NULL),
  (:'expired',1,repeat('c',64),960,1440,'https://example.test/expired','fixture','fixture',true,'published',now() - interval '1 day',now() - interval '1 hour'),
  (:'restricted',1,repeat('d',64),960,1440,'https://example.test/restricted','fixture','fixture',false,'published',now() - interval '1 day',NULL);
INSERT INTO puzivo.official_puzzles VALUES (:'puzzle', :'media', 1, '2x3', 17, 'xorshift32-fy-v1', 'ranked-v1');
INSERT INTO puzivo.official_challenges(id,puzzle_id,starts_at,ends_at,reference_ms,state)
  VALUES (:'challenge', :'puzzle', now()-interval '1 hour', now()+interval '1 hour', 3500, 'published');
INSERT INTO puzivo.official_sessions VALUES (:'session', :'owner', :'challenge', repeat('d',64), now(), now()+interval '10 minutes',NULL,NULL);
INSERT INTO puzivo.official_results(id,session_id,status,elapsed_ms,points,transposition_cost)
  VALUES (:'result', :'session', 'accepted',5200,650,7);

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
 ('moderation_reports','moderation_receipts','moderation_write_limits') AND relrowsecurity), 3::bigint, 'moderation storage enables RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.moderation_reports','SELECT'), 'players cannot read raw complaints');
SELECT ok(NOT has_function_privilege('anon','public.puzivo_moderation_action(text,jsonb,text)','EXECUTE'),
  'anonymous role cannot submit complaints');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'outsider', 'is_anonymous', true)::text, true) AS claim \gset
SELECT is(public.puzivo_moderation_action('block', jsonb_build_object('targetId', :'peer_member'), 'foreign') ->> 'status',
  '404', 'an opaque ID does not let an outsider block a league member');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','Private league'),
  'foreign') ->> 'status', '404', 'report rejects a league outside the actor scope');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','result','targetId',:'result','reason','Private result'),
  'foreign-result') ->> 'status', '404', 'report cannot reveal another player result');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'owner', 'is_anonymous', true)::text, true) AS claim \gset
SELECT public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','Review requested'),
  'report') -> 'body' ->> 'id' AS report \gset
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','Review requested'),
  'report') -> 'body' ->> 'id', :'report', 'matching retry returns the same receipt');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','Changed text'),
  'report') ->> 'status', '409', 'changed text cannot reuse a report key');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','player','targetId',:'peer_member','reason','Check member'),
  'member') ->> 'status', '200', 'a shared opaque member ID can be reported');
SELECT is(public.puzivo_moderation_action('block', jsonb_build_object('targetId', :'peer'), 'auth-id') ->> 'status',
  '404', 'auth UUID is outside the player target contract');
SELECT is(public.puzivo_moderation_action('block', jsonb_build_object('targetId', :'owner_member'), 'self') ->> 'status',
  '404', 'the caller cannot block their own membership');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','media','targetId',:'media','reason','Review license'),
  'media') ->> 'status', '200', 'a published catalog asset can be reported');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','media','targetId',:'hidden','reason','Hidden asset'),
  'hidden') ->> 'status', '404', 'a draft asset cannot be located through reporting');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','media','targetId',:'expired','reason','Hidden asset'),
  'expired') ->> 'status', '404', 'a rights-expired asset cannot be located through reporting');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','media','targetId',:'restricted','reason','Hidden asset'),
  'restricted') ->> 'status', '404', 'an asset outside the public catalog cannot be located through reporting');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','result','targetId',:'result','reason','Review my result'),
  'result') ->> 'status', '200', 'actors can ask for review of their own stored result');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','ad','targetId',:'result','reason','No delivered ad'),
  'ad') ->> 'status', '404', 'pre-delivery advertising targets are unavailable');
SELECT is(public.puzivo_moderation_action('block', jsonb_build_object('targetId', :'peer_member'), 'block') -> 'body' ->> 'id',
  :'peer_member', 'block acknowledges the same scoped membership');
RESET ROLE;
SELECT is((SELECT count(*) FROM puzivo.moderation_reports WHERE reporter_id = :'owner'), 4::bigint,
  'retries and denied targets create no additional reports');
SELECT is((SELECT count(*) FROM puzivo.private_sharing_blocks WHERE blocker_id = :'owner' AND blocked_id = :'peer'), 1::bigint,
  'block applies to the existing shared-access relation');
UPDATE puzivo.moderation_write_limits SET attempts = 10, window_start = clock_timestamp() + interval '1 hour'
  WHERE actor_id = :'owner' AND action = 'report';
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','New reason'),
  'fresh') ->> 'status', '429', 'new report writes use the hourly quota');
SELECT is(public.puzivo_moderation_action('report', jsonb_build_object('targetType','league','targetId',:'league','reason','Review requested'),
  'report') -> 'body' ->> 'id', :'report', 'an existing receipt remains retryable at the quota');
RESET ROLE;

SELECT * FROM finish(true);
ROLLBACK;
