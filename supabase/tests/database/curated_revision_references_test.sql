BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(6);

INSERT INTO puzivo.catalog_revisions(asset_id, version, sha256, width, height, source_url, license_key, credit,
  worldwide, state, published_at)
VALUES ('b0820000-0000-4000-8000-000000000001', 1, repeat('a',64), 1080, 1620,
  'https://example.test/media/one', 'fixture', 'Synthetic revision', true, 'published', '2026-01-01');
INSERT INTO puzivo.official_puzzles VALUES ('b0820000-0000-4000-8000-000000000002',
  'b0820000-0000-4000-8000-000000000001', 1, '2x3', 42, 'xorshift32-fy-v1', 'ranked-v1');
INSERT INTO puzivo.official_challenges(id, puzzle_id, starts_at, ends_at, reference_ms, state)
VALUES ('b0820000-0000-4000-8000-000000000003','b0820000-0000-4000-8000-000000000002',
  '2026-01-01', '2026-01-02', 5000, 'published');
INSERT INTO puzivo.catalog_revisions(asset_id, version, sha256, width, height, source_url, license_key, credit,
  worldwide, state, published_at)
VALUES ('b0820000-0000-4000-8000-000000000001', 2, repeat('b',64), 1080, 1620,
  'https://example.test/media/two', 'fixture', 'Synthetic crop revision', true, 'draft', null);

SELECT throws_ok($$UPDATE puzivo.catalog_revisions SET sha256=repeat('f',64)
   WHERE asset_id='b0820000-0000-4000-8000-000000000001' AND version=1$$,
  '23514', 'Catalog revision content and provenance are immutable', 'old media hash cannot be replaced');
SELECT throws_ok($$UPDATE puzivo.official_puzzles SET asset_version=2
   WHERE id='b0820000-0000-4000-8000-000000000002'$$,
  '23514', NULL, 'official puzzle cannot be silently repointed');
SELECT throws_ok($$DELETE FROM puzivo.catalog_revisions
   WHERE asset_id='b0820000-0000-4000-8000-000000000001' AND version=1$$,
  '23503', NULL, 'official challenge keeps its exact asset revision');
SELECT is(
  (SELECT catalog.sha256 FROM puzivo.official_challenges AS ch
    JOIN puzivo.official_puzzles AS p ON ch.puzzle_id=p.id
    JOIN puzivo.catalog_revisions AS catalog ON catalog.asset_id=p.asset_id AND catalog.version=p.asset_version
    WHERE ch.id='b0820000-0000-4000-8000-000000000003'), repeat('a',64),
  'the old challenge resolves its original hash after a new crop revision');
SELECT is((SELECT sha256 FROM puzivo.catalog_revisions
    WHERE asset_id='b0820000-0000-4000-8000-000000000001' AND version=2), repeat('b',64),
  'a new crop carries its own immutable hash');
SELECT throws_ok($$INSERT INTO puzivo.catalog_revisions
  (asset_id,version,sha256,width,height,source_url,license_key,credit,state,published_at) VALUES
  ('b0820000-0000-4000-8000-000000000004',1,repeat('a',64),1080,1620,'https://example.test/media','','Fixture','published','2026-01-01')$$,
  '23514', NULL, 'a catalog publication cannot omit the license');
SELECT * FROM finish(true);
ROLLBACK;
