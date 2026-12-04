BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = extensions, pg_catalog;
SELECT plan(17);

INSERT INTO auth.users (id, email)
VALUES ('11111111-1111-4111-8111-111111111111', 'identity-test-one@example.test'),
       ('22222222-2222-4222-8222-222222222222', 'identity-test-two@example.test');
INSERT INTO puzivo.profiles (id)
VALUES ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');

SELECT is((SELECT count(DISTINCT player_number)::int FROM puzivo.profiles WHERE id IN
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')), 2,
  'profiles receive distinct player numbers');
SELECT throws_ok(
  $$ INSERT INTO puzivo.profiles (id) VALUES ('99999999-9999-4999-8999-999999999999') $$,
  '23503', NULL, 'profile requires an Auth account');
SELECT throws_ok(
  $$ UPDATE puzivo.profiles SET player_number = 999999 WHERE id = '11111111-1111-4111-8111-111111111111' $$,
  '428C9', NULL, 'player number cannot be overwritten explicitly');
SELECT throws_ok(
  $$ UPDATE puzivo.profiles SET player_number = DEFAULT WHERE id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', 'Player identity is immutable', 'identity cannot allocate a second player number');
SELECT throws_ok(
  $$ UPDATE puzivo.profiles SET ranking_country = 'az' WHERE id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', NULL, 'country requires an uppercase ISO-shaped value');

INSERT INTO puzivo.installations (id, profile_id)
VALUES ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111');
SELECT throws_ok(
  $$ INSERT INTO puzivo.installations (id, profile_id)
     VALUES ('33333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222') $$,
  '23505', NULL, 'installation cannot be claimed by another profile');
SELECT throws_ok(
  $$ DELETE FROM auth.users WHERE id = '11111111-1111-4111-8111-111111111111' $$,
  '23503', NULL, 'app data must be reconciled before deleting the Auth user');

INSERT INTO puzivo.account_deletions (id, profile_id, receipt_hash, receipt_expires_at)
VALUES ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111',
        decode(repeat('01', 32), 'hex'), now() + interval '1 hour');
SELECT throws_ok(
  $$ INSERT INTO puzivo.account_deletions (id, profile_id, receipt_hash, receipt_expires_at)
     VALUES ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111',
             decode(repeat('02', 32), 'hex'), now() + interval '1 hour') $$,
  '23505', NULL, 'one deletion request per active profile');
SELECT throws_ok(
  $$ UPDATE puzivo.account_deletions SET state = 'complete' WHERE id = '44444444-4444-4444-8444-444444444444' $$,
  '23514', NULL, 'completed deletion requires a completion timestamp');

INSERT INTO puzivo.account_exports (id, profile_id)
VALUES ('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111');
SELECT throws_ok(
  $$ UPDATE puzivo.account_exports SET state = 'ready' WHERE id = '66666666-6666-4666-8666-666666666666' $$,
  '23514', NULL, 'ready export requires an expiring artifact');
SELECT ok(
  (SELECT bool_and(c.relrowsecurity) AND count(*) = 4
   FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'puzivo' AND c.relkind = 'r'
     AND c.relname IN ('profiles','installations','account_deletions','account_exports')),
  'all identity tables enable RLS');
SELECT ok(NOT has_schema_privilege('anon', 'puzivo', 'USAGE'), 'public API role has no schema access');
SELECT ok(NOT has_schema_privilege('authenticated', 'puzivo', 'USAGE'), 'authenticated API role has no schema access');
SELECT ok(NOT has_schema_privilege('service_role', 'puzivo', 'USAGE'), 'service API role has no broad schema access');
SELECT ok(NOT has_function_privilege('authenticated', 'puzivo.enforce_profile_identity()', 'EXECUTE'),
  'authenticated role cannot directly execute trigger function');

UPDATE puzivo.account_deletions SET state = 'complete', completed_at = statement_timestamp()
WHERE id = '44444444-4444-4444-8444-444444444444';
DELETE FROM puzivo.profiles WHERE id = '11111111-1111-4111-8111-111111111111';
SELECT is((SELECT profile_id FROM puzivo.account_deletions WHERE id = '44444444-4444-4444-8444-444444444444'),
  NULL::uuid, 'status receipt can survive profile removal without the profile identifier');
SELECT ok(NOT EXISTS (SELECT FROM puzivo.installations WHERE id = '33333333-3333-4333-8333-333333333333')
  AND NOT EXISTS (SELECT FROM puzivo.account_exports WHERE id = '66666666-6666-4666-8666-666666666666'),
  'profile deletion cascades installation and export state');
SELECT * FROM finish(true);
ROLLBACK;
