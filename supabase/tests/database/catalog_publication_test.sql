BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(14);

SELECT ok(NOT has_table_privilege('anon', 'puzivo.catalog_publication_receipts', 'SELECT'),
  'anonymous users cannot read receipts');
SELECT ok(NOT has_table_privilege('authenticated', 'puzivo.catalog_publication_events', 'UPDATE'),
  'players cannot edit audit history');
SELECT ok(NOT has_function_privilege('service_role',
  'puzivo.stage_catalog_revision(uuid,integer,text,text,text,text,text,text,text,timestamptz,timestamptz,text[])', 'EXECUTE'),
  'API service role cannot register a receipt');
SELECT ok(NOT has_function_privilege('anon',
  'public.puzivo_catalog_publication_command(text,uuid,integer,timestamptz,text)', 'EXECUTE'),
  'anonymous users cannot execute the publication command');
SELECT ok(NOT has_function_privilege('anon',
  'puzivo_rpc.official_transaction(text,uuid,uuid,text,text,text,integer,integer)', 'EXECUTE'),
  'new anonymous schema usage does not permit ranked transactions');

SELECT throws_ok($$SELECT puzivo.stage_catalog_revision('ab084000-0000-4000-8000-000000000001', 1,
  repeat('a',64), repeat('b',64), repeat('c',64), 'https://example.test/media/1', 'synthetic',
  'Fixture', 'Reviewer', now(), NULL, '{XX}')$$, '22023', 'Unknown catalog country',
  'reject unknown country codes');
SELECT lives_ok($$SELECT puzivo.stage_catalog_revision('ab084000-0000-4000-8000-000000000001', 1,
  repeat('a',64), repeat('b',64), repeat('c',64), 'https://example.test/media/1', 'synthetic',
  'Fixture', 'Reviewer', now(), NULL, '{TR,AZ,AZ}')$$, 'valid curated stage commits once');
SELECT lives_ok($$SELECT puzivo.stage_catalog_revision('ab084000-0000-4000-8000-000000000001', 1,
  repeat('a',64), repeat('b',64), repeat('c',64), 'https://example.test/media/1', 'synthetic',
  'Fixture', 'Reviewer', now(), NULL, '{AZ,TR}')$$, 'canonical stage retry accepts the same country set');
SELECT throws_ok($$SELECT puzivo.stage_catalog_revision('ab084000-0000-4000-8000-000000000001', 1,
  repeat('a',64), repeat('a',64), repeat('c',64), 'https://example.test/media/1', 'synthetic',
  'Fixture', 'Reviewer', now(), NULL, '{AZ,TR}')$$, '23514', 'Conflicting catalog object receipt',
  'different thumbnail hash conflicts with an existing receipt');
SELECT throws_ok($$UPDATE puzivo.catalog_publication_receipts SET countries = '{}'$$,
  '23514', NULL, 'receipt policy is immutable');

UPDATE puzivo.catalog_revisions SET state = 'published', published_at = now() + interval '1 hour'
  WHERE asset_id='ab084000-0000-4000-8000-000000000001';
UPDATE puzivo.catalog_revisions SET state = 'archived', archived_at = now()
  WHERE asset_id='ab084000-0000-4000-8000-000000000001';
SELECT ok(NOT public.puzivo_catalog_object_allowed('ab084000-0000-4000-8000-000000000001',
  1, repeat('a',64), 'AZ'), 'canceled future publication does not expose bytes');
SELECT is((SELECT count(*) FROM public.puzivo_catalog_manifest('AZ', NULL)
  WHERE id='ab084000-0000-4000-8000-000000000001'), 0::bigint, 'archive never appears in the manifest');

UPDATE puzivo.catalog_revisions SET published_at = now() - interval '1 hour'
  WHERE asset_id='ab084000-0000-4000-8000-000000000001';
SELECT ok(public.puzivo_catalog_object_allowed('ab084000-0000-4000-8000-000000000001',
  1, repeat('a',64), 'AZ'), 'archival of active media preserves exact eligible historical object');
SELECT ok(NOT public.puzivo_catalog_object_allowed('ab084000-0000-4000-8000-000000000001',
  1, repeat('a',64), 'US'), 'archive preserves regional delivery policy');

SELECT * FROM finish(true);
ROLLBACK;
