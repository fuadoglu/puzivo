BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = extensions, pg_catalog;
SELECT plan(21);

SET LOCAL ROLE anon;
SELECT is((SELECT count(*)::integer FROM public.puzivo_countries_public), 249, 'published geography exposes 249 ISO-alpha-2 codes');
SELECT is((SELECT min("countryCount") FROM public.puzivo_countries_public), 249, 'projection carries the expected untruncated row count');
SELECT is((SELECT count(DISTINCT "geoVersion")::integer FROM public.puzivo_countries_public), 1, 'public projection is a versioned snapshot');
SELECT is((SELECT region FROM public.puzivo_countries_public WHERE code = 'AZ'), 'ASIA', 'AZ uses its M49 major region');
SELECT is((SELECT region FROM public.puzivo_countries_public WHERE code = 'TW'), 'ASIA', 'TW uses CLDR Eastern Asia');
SELECT is((SELECT region FROM public.puzivo_countries_public WHERE code = 'AQ'), NULL::text, 'AQ has no major region');
SELECT results_eq($$SELECT "configVersion", "supportedLocales" FROM public.puzivo_bootstrap_public$$,
  $$VALUES (1, ARRAY['en']::text[])$$, 'anonymous bootstrap exposes only the shipped locale');
SELECT throws_ok($$SELECT * FROM puzivo.client_config$$, '42501', NULL, 'internal config cannot be queried by the public role');
SELECT throws_ok($$SELECT puzivo.catalog_cache_token()$$, '42501', NULL, 'private token helper has no schema access');
RESET ROLE;
SELECT ok(NOT has_table_privilege('authenticated', 'public.puzivo_countries_public', 'INSERT'), 'authenticated callers cannot modify country mappings');
SELECT throws_ok($$UPDATE puzivo.geo_countries SET region = 'EUROPE' WHERE code = 'AZ'$$,
  '23514', NULL, 'sealed country mappings cannot be rewritten');
SELECT throws_ok($$INSERT INTO puzivo.geo_countries VALUES ('m49-2026-12-04', 'ZZ', 'EUROPE')$$,
  '23514', NULL, 'sealed snapshot cannot grow');
INSERT INTO puzivo.geo_versions(id) VALUES ('unsealed-fixture');
SELECT throws_ok($$UPDATE puzivo.geo_versions SET sealed = true WHERE id = 'unsealed-fixture'$$,
  '23514', NULL, 'an empty geography cannot become a published snapshot');
SELECT throws_ok($$UPDATE puzivo.client_config SET geo_version = 'unsealed-fixture'$$,
  '23503', NULL, 'bootstrap cannot activate an unsealed snapshot');
SELECT throws_ok($$UPDATE puzivo.geo_versions SET sealed = false WHERE id = 'm49-2026-12-04'$$,
  '23514', NULL, 'sealed versions cannot be unsealed');

CREATE TEMP TABLE bootstrap_tokens AS SELECT "catalogVersion" AS before_draft FROM public.puzivo_bootstrap_public;
INSERT INTO puzivo.catalog_revisions(asset_id, version, sha256, width, height, source_url, license_key, credit)
VALUES ('aaaa0001-0000-4000-8000-000000000001', 1, repeat('a',64), 960, 1440, 'https://example.test/photo', 'fixture', 'fixture');
SELECT is((SELECT "catalogVersion" FROM public.puzivo_bootstrap_public),
  (SELECT before_draft FROM bootstrap_tokens), 'draft edits do not invalidate the public catalog');
UPDATE puzivo.catalog_revisions SET state = 'published', worldwide = true,
  published_at = statement_timestamp() + interval '1.5 seconds',
  rights_expires_at = statement_timestamp() + interval '3 seconds'
WHERE asset_id = 'aaaa0001-0000-4000-8000-000000000001';
ALTER TABLE bootstrap_tokens ADD COLUMN scheduled text, ADD COLUMN released text, ADD COLUMN expired text;
UPDATE bootstrap_tokens SET scheduled = (SELECT "catalogVersion" FROM public.puzivo_bootstrap_public);
SELECT ok((SELECT scheduled <> before_draft FROM bootstrap_tokens), 'publication scheduling changes the catalog token');
SELECT pg_sleep_until((SELECT published_at + interval '50 ms' FROM puzivo.catalog_revisions
 WHERE asset_id = 'aaaa0001-0000-4000-8000-000000000001'));
UPDATE bootstrap_tokens SET released = (SELECT "catalogVersion" FROM public.puzivo_bootstrap_public);
SELECT ok((SELECT released <> scheduled FROM bootstrap_tokens), 'scheduled publication advances token without a write');
SELECT pg_sleep_until((SELECT rights_expires_at + interval '50 ms' FROM puzivo.catalog_revisions
 WHERE asset_id = 'aaaa0001-0000-4000-8000-000000000001'));
UPDATE bootstrap_tokens SET expired = (SELECT "catalogVersion" FROM public.puzivo_bootstrap_public);
SELECT ok((SELECT expired <> released FROM bootstrap_tokens), 'rights expiry advances token without a write');
UPDATE puzivo.catalog_revisions SET state = 'archived' WHERE asset_id = 'aaaa0001-0000-4000-8000-000000000001';
SELECT isnt((SELECT "catalogVersion" FROM public.puzivo_bootstrap_public),
  (SELECT expired FROM bootstrap_tokens), 'archive invalidates the prior token');
SELECT matches((SELECT "catalogVersion" FROM public.puzivo_bootstrap_public), '^[a-f0-9]{32}$', 'catalog version is an opaque token');

SELECT * FROM finish(true);
ROLLBACK;
