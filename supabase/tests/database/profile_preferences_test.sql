BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(15);

\set actor 'af070000-0000-4000-8000-000000000001'
\set other 'af070000-0000-4000-8000-000000000002'
INSERT INTO auth.users(id) VALUES (:'actor'), (:'other');
INSERT INTO puzivo.profiles(id, nickname, ranking_country) VALUES (:'actor', 'First name', 'AZ'), (:'other', 'Other name', NULL);

SELECT ok(NOT has_table_privilege('authenticated','puzivo.profile_update_receipts','SELECT'), 'receipts deny direct reads');
SELECT ok(NOT has_function_privilege('anon','public.puzivo_update_profile(jsonb,text)','EXECUTE'), 'anonymous profile writes denied');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'actor', 'is_anonymous', true)::text, true) AS claims \gset
SELECT is(public.puzivo_update_profile('{}', 'empty') ->> 'status', '400', 'empty patch denied');
SELECT is(public.puzivo_update_profile('{"rankingCountry":"GB"}', 'country') ->> 'status', '400', 'country cannot be set through profile preferences');
SELECT is(public.puzivo_update_profile('{"nickname":" leading"}', 'nickname') ->> 'status', '400', 'surrounding space denied');
SELECT is(public.puzivo_update_profile(jsonb_build_object('nickname', 'test' || chr(8238)), 'bidi') ->> 'status', '400', 'direction override in nickname denied');
SELECT is(public.puzivo_update_profile('{"locale":"fr"}', 'locale') ->> 'status', '400', 'an unshipped locale is unavailable');
SELECT is(public.puzivo_update_profile('{"locale":"EN"}', 'locale') -> 'body' ->> 'locale', 'en', 'exact shipped locale canonicalizes case');
SELECT is(public.puzivo_update_profile('{"nickname":"Sınaq"}', 'nickname') -> 'body' ->> 'nickname', 'Sınaq', 'Unicode nickname accepted');
SELECT is(public.puzivo_update_profile('{"nickname":null}', 'nickname') ->> 'status', '409', 'retained key denies a different patch');
SELECT is(public.puzivo_update_profile('{"nickname":null}', 'clear') -> 'body' -> 'nickname', 'null'::jsonb, 'nullable nickname clears');
SELECT is(public.puzivo_update_profile('{"nickname":"Sınaq"}', 'nickname') -> 'body' -> 'nickname', 'null'::jsonb, 'earlier retry preserves the newer edit');
RESET ROLE;
SELECT is((SELECT ranking_country FROM puzivo.profiles WHERE id = :'actor'), 'AZ'::varchar, 'stored ranking country survives preference edits');
SELECT is((SELECT nickname FROM puzivo.profiles WHERE id = :'other'), 'Other name'::varchar, 'a different profile is untouched');
UPDATE puzivo.profiles SET access_state = 'deleting' WHERE id = :'actor';
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_update_profile('{"nickname":"Sınaq"}', 'nickname') ->> 'status', '404', 'deleting profile denies even a replay');
RESET ROLE;
SELECT * FROM finish(true);
ROLLBACK;
