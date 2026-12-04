BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(14);

SELECT is((SELECT player_number FROM puzivo.profiles JOIN puzivo.installations ON profile_id = profiles.id
  WHERE installations.id = '88888888-8888-4888-8888-888888888888'), 700::bigint, 'the existing installation and player number survived');
SELECT is((SELECT state FROM puzivo.catalog_revisions WHERE asset_id = '88888888-8888-4888-8888-888888888889'),
  'draft', 'catalog state survived');
SELECT is((SELECT d.state || ':' || p.access_state FROM puzivo.account_deletions AS d JOIN puzivo.profiles AS p ON p.id = d.profile_id
  WHERE d.id = 'af060000-0000-4000-8000-000000000003' AND d.receipt_hash = sha256(convert_to('restore-test-receipt','UTF8'))),
  'pending:deleting', 'deletion state and receipt digest survived');
SELECT is((SELECT m.role FROM puzivo.leagues AS l JOIN puzivo.league_members AS m ON m.league_id = l.id AND m.player_id = l.owner_id
  WHERE l.id = 'af060000-0000-4000-8000-000000000004'), 'owner', 'the deferred owner relationship survived');
SELECT is((SELECT t.points FROM puzivo.official_score_totals AS t JOIN puzivo.official_score_ledger AS l ON l.result_id = t.result_id
  WHERE l.event_id = 'af110000-0000-4000-8000-000000000005' AND l.event_type = 'award'), 612, 'the migrated official award survived restoration');
SELECT is((SELECT country FROM puzivo.ranking_country_history WHERE player_id = '77777777-7777-4777-8777-777777777777'
  AND action = 'legacy'), 'AZ', 'the prior versioned ranking country survived restoration');
SELECT ok(NOT (SELECT enabled FROM puzivo.private_sharing_settings WHERE singleton), 'UGC remains disabled');
SELECT ok(NOT (SELECT enabled FROM puzivo.ad_delivery_settings WHERE singleton), 'ads remain disabled');
SELECT ok(NOT has_schema_privilege('authenticated','puzivo','USAGE'), 'database grants still isolate private data');
SELECT ok(NOT has_function_privilege('anon','public.puzivo_identity_bootstrap(uuid,text,text)','EXECUTE'), 'anonymous role cannot provision profiles');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"af060000-0000-4000-8000-000000000001","is_anonymous":true}', true) AS claims \gset
SELECT is((SELECT count(*) FROM public.puzivo_profile_self), 0::bigint, 'the restored deleting profile is hidden by RLS');
SELECT is(public.puzivo_identity_bootstrap('af060000-0000-4000-8000-000000000005', 'en', 'restore-test') ->> 'status',
  '404', 'the restored deleting account cannot bootstrap');
SELECT set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","is_anonymous":true}', true) AS claims \gset
SELECT is((SELECT "playerNumber" FROM public.puzivo_profile_self), '700', 'the restored active player can read their own profile');
RESET ROLE;

INSERT INTO puzivo.profiles(id) VALUES ('af060000-0000-4000-8000-000000000002');
SELECT cmp_ok(
  (SELECT player_number FROM puzivo.profiles WHERE id = 'af060000-0000-4000-8000-000000000002'), '>',
  (SELECT player_number FROM puzivo.profiles WHERE id = 'af060000-0000-4000-8000-000000000001'), 'sequence allocates after the previous value');
SELECT * FROM finish(true);
ROLLBACK;
