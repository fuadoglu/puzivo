BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(16);

\set guest 'ad530000-0000-4000-8000-000000000001'
\set other 'ad530000-0000-4000-8000-000000000002'
\set registered 'ad530000-0000-4000-8000-000000000003'
\set install_one 'ad530000-0000-4000-8000-000000000011'
\set install_two 'ad530000-0000-4000-8000-000000000012'
\set install_three 'ad530000-0000-4000-8000-000000000013'

INSERT INTO auth.users(id) VALUES (:'guest'), (:'other'), (:'registered');
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace
  AND relname IN ('identity_bootstrap_receipts','identity_bootstrap_limits') AND relrowsecurity),
  2::bigint, 'bootstrap relations enable RLS');
SELECT ok(NOT has_function_privilege('anon','public.puzivo_identity_bootstrap(uuid,text,text)','EXECUTE'),
  'unauthenticated role cannot initialize an online profile');
SELECT ok(NOT has_function_privilege('service_role','public.puzivo_identity_bootstrap(uuid,text,text)','EXECUTE'),
  'service key has no bootstrap grant');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.identity_bootstrap_receipts','SELECT'),
  'player roles cannot read receipt tables');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'guest', 'is_anonymous', true)::text, true) AS claim \gset
SELECT public.puzivo_identity_bootstrap(:'install_one', 'en-GB', 'first') -> 'body' AS first \gset
SELECT is(:'first'::jsonb ->> 'locale', 'en', 'region variant falls back to the shipped language');
SELECT is(:'first'::jsonb -> 'rankingCountry', 'null'::jsonb, 'bootstrap does not assign a ranking country');
SELECT is(:'first'::jsonb ->> 'accountType', 'guest', 'bootstrap derives the account type from verified claims');
SELECT is(public.puzivo_identity_bootstrap(:'install_one', 'en-GB', 'first') -> 'body', :'first'::jsonb,
  'replayed request returns the same player number and profile');
SELECT is(public.puzivo_identity_bootstrap(:'install_two', 'en-GB', 'first') ->> 'status',
  '409', 'a used key cannot bind a different installation');
SELECT is(public.puzivo_identity_bootstrap(:'install_two', 'az', 'second') -> 'body', :'first'::jsonb,
  'another installation preserves the established account and locale');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'other', 'is_anonymous', true)::text, true) AS claim \gset
SELECT is(public.puzivo_identity_bootstrap(:'install_one', 'en', 'cross') ->> 'status', '409',
  'another signed actor cannot claim an existing installation');
RESET ROLE;
SELECT ok(NOT EXISTS(SELECT 1 FROM puzivo.profiles WHERE id = :'other'), 'a rejected installation creates no profile');
SELECT is((SELECT count(*) FROM puzivo.installations WHERE profile_id = :'guest'), 2::bigint,
  'closures and retries preserve exactly two installations');
UPDATE puzivo.profiles SET access_state = 'deleting' WHERE id = :'guest';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'guest', 'is_anonymous', true)::text, true) AS claim \gset
SELECT is(public.puzivo_identity_bootstrap(:'install_one', 'en-GB', 'first') ->> 'status', '404',
  'an old idempotency key cannot resurrect a deleting account');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'registered', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_identity_bootstrap(:'install_three', 'az', 'register') -> 'body' ->> 'accountType',
  'registered', 'registered accounts use the same initialization path');
RESET ROLE;
UPDATE puzivo.identity_bootstrap_limits SET attempts = 30, window_start = clock_timestamp() + interval '1 minute'
  WHERE actor_id = :'registered';
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_identity_bootstrap(:'install_three', 'az', 'brand-new-key') ->> 'status',
  '429', 'fresh mutation keys have a per-actor rate limit');
RESET ROLE;
SELECT * FROM finish(true);
ROLLBACK;
