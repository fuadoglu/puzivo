BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = extensions, pg_catalog;

SELECT plan(19);

INSERT INTO auth.users (id, email) VALUES
('aaaaaaaa-0000-4000-8000-000000000001','catalog-guest@example.test'),
('aaaaaaaa-0000-4000-8000-000000000002','catalog-member@example.test'),
('aaaaaaaa-0000-4000-8000-000000000003','catalog-deleting@example.test');
INSERT INTO puzivo.profiles (id, nickname, access_state) VALUES
('aaaaaaaa-0000-4000-8000-000000000001', 'Guest', 'active'),
('aaaaaaaa-0000-4000-8000-000000000002', 'Member', 'active'),
('aaaaaaaa-0000-4000-8000-000000000003', 'Deleting', 'deleting');

INSERT INTO puzivo.catalog_revisions
(asset_id, version, sha256, width, height, source_url, license_key, credit, worldwide, state, published_at, rights_expires_at)
SELECT id::uuid, ver, repeat('a', 64), 960, 1440, 'https://example.test/source', 'fixture', 'Catalog fixture',
  world, state, effective, expiry
FROM (VALUES
  ('bbbbbbbb-0000-4000-8000-000000000001', 1, true, 'archived', now()-interval '3 days', NULL::timestamptz),
  ('bbbbbbbb-0000-4000-8000-000000000001', 2, true, 'published', now()-interval '1 day', NULL),
  ('bbbbbbbb-0000-4000-8000-000000000002', 1, true, 'draft', NULL, NULL),
  ('bbbbbbbb-0000-4000-8000-000000000003', 1, false, 'published', now()-interval '1 day', NULL),
  ('bbbbbbbb-0000-4000-8000-000000000004', 1, true, 'published', now()-interval '2 days', now()-interval '1 day'),
  ('bbbbbbbb-0000-4000-8000-000000000005', 1, true, 'published', now()+interval '1 day', NULL),
  ('bbbbbbbb-0000-4000-8000-000000000006', 1, true, 'published', now()-interval '1 day', NULL)
) AS fixtures(id,ver,world,state,effective,expiry);

SELECT throws_ok(
  $$UPDATE puzivo.catalog_revisions SET state = 'published'
    WHERE asset_id = 'bbbbbbbb-0000-4000-8000-000000000001' AND version=1$$,
  '23505', NULL, 'only one published revision per asset');
SELECT throws_ok(
  $$UPDATE puzivo.catalog_revisions SET sha256 = repeat('b', 64) WHERE state = 'draft'$$,
  '23514', 'Catalog revision content and provenance are immutable', 'content hash cannot be overwritten');
SELECT throws_ok(
  $$UPDATE puzivo.catalog_revisions SET license_key = 'other' WHERE state = 'draft'$$,
  '23514', NULL, 'rights history cannot be overwritten');
SELECT throws_ok(
  $$INSERT INTO puzivo.catalog_revisions (asset_id,version,sha256,width,height,source_url,license_key,credit)
    VALUES (gen_random_uuid(),1,repeat('a',64),900,900,'https://example.test/image','fixture','fixture')$$,
  '23514', NULL, 'catalog requires exact portrait ratio');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid='puzivo.catalog_revisions'::regclass), 'catalog enables RLS');
SELECT ok(NOT has_schema_privilege('anon','puzivo','USAGE'), 'anonymous role has no access to internal schema');
SELECT ok(NOT has_table_privilege('anon','public.puzivo_profile_self','SELECT'), 'public role cannot read own-profile projection');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.profiles','UPDATE'), 'authenticated role cannot update profiles');
SELECT ok(NOT has_column_privilege('anon','puzivo.catalog_revisions','source_url','SELECT'), 'anonymous role cannot read catalog provenance fields');
SELECT ok(NOT has_table_privilege('service_role','public.puzivo_profile_self','SELECT'), 'service key cannot use own profile projection');

SET LOCAL ROLE anon;
SELECT results_eq(
  $$SELECT id::text, version FROM public.puzivo_catalog_public ORDER BY id$$,
  $$VALUES ('bbbbbbbb-0000-4000-8000-000000000001'::text,2), ('bbbbbbbb-0000-4000-8000-000000000006',1)$$,
  'public view shows only approved worldwide currently licensed revisions');
SELECT throws_ok($$SELECT * FROM puzivo.catalog_revisions$$, '42501', NULL, 'private-schema catalog relation cannot be queried directly');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","is_anonymous":true}';
SELECT results_eq(
  $$SELECT nickname::text, "accountType" FROM public.puzivo_profile_self$$,
  $$VALUES ('Guest'::text,'guest'::text)$$,
  'signed-in guest sees only their own profile');
SELECT results_eq(
  $$SELECT count(*) FROM public.puzivo_profile_self WHERE id='aaaaaaaa-0000-4000-8000-000000000002'$$,
  $$VALUES (0::bigint)$$,
  'an own-profile caller cannot select another ID');
SELECT throws_ok($$SELECT * FROM puzivo.profiles$$, '42501', NULL, 'private-schema profiles cannot be queried directly');
SET LOCAL "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","is_anonymous":false}';
SELECT results_eq(
  $$SELECT nickname::text, "accountType" FROM public.puzivo_profile_self$$,
  $$VALUES ('Member'::text,'registered'::text)$$,
  'registered player sees only their own profile');
SET LOCAL "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","is_anonymous":false}';
SELECT results_eq($$SELECT count(*) FROM public.puzivo_profile_self$$, $$VALUES (0::bigint)$$,
  'deleting profile is unavailable');
SET LOCAL "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","is_anonymous":"true"}';
SELECT results_eq($$SELECT count(*) FROM public.puzivo_profile_self$$, $$VALUES (0::bigint)$$,
  'only a boolean account-type claim is valid');
RESET ROLE;
SELECT ok(NOT has_table_privilege('anon','public.puzivo_catalog_public','INSERT'), 'anonymous catalog projection is read-only');

SELECT * FROM finish(true);
ROLLBACK;
