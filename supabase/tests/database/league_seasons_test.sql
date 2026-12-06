BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SET LOCAL TIME ZONE 'Pacific/Auckland';
SELECT plan(21);

\set owner 'af100000-0000-4000-8000-000000000001'
\set peer 'af100000-0000-4000-8000-000000000002'
\set league 'af100000-0000-4000-8000-000000000003'
\set foreign_league 'af100000-0000-4000-8000-000000000004'
\set peer_member 'af100000-0000-4000-8000-000000000005'
\set foreign_member 'af100000-0000-4000-8000-000000000006'
\set asset 'af100000-0000-4000-8000-000000000007'
\set puzzle 'af100000-0000-4000-8000-000000000008'
\set season 'af100000-0000-4000-8000-000000000009'
\set overlap 'af100000-0000-4000-8000-000000000010'
\set challenge 'af100000-0000-4000-8000-000000000011'
\set independent 'af100000-0000-4000-8000-000000000012'

INSERT INTO auth.users(id) VALUES (:'owner'), (:'peer');
INSERT INTO puzivo.profiles(id) VALUES (:'owner'), (:'peer');
INSERT INTO puzivo.leagues(id,owner_id,name,cadence) VALUES
  (:'league', :'owner', 'Season fixture', 'weekly'), (:'foreign_league', :'owner', 'Other league', 'weekly');
INSERT INTO puzivo.league_members(league_id,player_id,role) VALUES (:'league', :'owner','owner'), (:'foreign_league', :'owner','owner');
INSERT INTO puzivo.league_members(id,league_id,player_id,role) VALUES
  (:'peer_member', :'league', :'peer','member'), (:'foreign_member', :'foreign_league', :'peer','member');
INSERT INTO puzivo.catalog_revisions(asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at)
VALUES (:'asset', 1, repeat('c',64), 960,1440,'https://example.test/season','fixture','fixture',true,'published','2025-01-01T00:00:00Z');
INSERT INTO puzivo.official_puzzles VALUES (:'puzzle', :'asset', 1, '2x3', 17, 'xorshift32-fy-v1', 'ranked-v1');
INSERT INTO puzivo.league_seasons(id,league_id,cadence,starts_at,ends_at) VALUES
  (:'season', :'league', 'weekly', '2026-01-05T00:00:00Z','2026-01-12T00:00:00Z'),
  (:'overlap', :'league', 'monthly', '2026-01-01T00:00:00Z','2026-02-01T00:00:00Z'),
  (:'independent', :'foreign_league', 'weekly', '2026-01-05T00:00:00Z','2026-01-12T00:00:00Z');

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
  ('league_seasons','league_season_challenges','league_season_standings') AND relrowsecurity), 3::bigint, 'league season tables require RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.league_season_standings','SELECT'), 'no direct cross-league standings access');
SELECT throws_ok(format('INSERT INTO puzivo.league_seasons(league_id,cadence,starts_at,ends_at) VALUES (%L,%L,%L,%L)',
  :'league','weekly','2026-01-05T00:01:00Z','2026-01-12T00:01:00Z'), '23514', NULL, 'season boundaries are aligned to UTC');
SELECT throws_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'season'),
  '23514', NULL, 'cannot publish a season without challenges');
SELECT throws_ok(format('INSERT INTO puzivo.league_season_challenges(league_id,season_id,curated_puzzle_id,starts_at,ends_at,reference_ms)
  VALUES (%L,%L,%L,%L,%L,5000)',:'foreign_league',:'season',:'puzzle','2026-01-06T00:00:00Z','2026-01-07T00:00:00Z'),
  '23514', NULL, 'a challenge cannot use a season from a different league');
SELECT throws_ok(format('INSERT INTO puzivo.league_season_challenges(league_id,season_id,curated_puzzle_id,starts_at,ends_at,reference_ms)
  VALUES (%L,%L,%L,%L,%L,5000)',:'league',:'season',:'puzzle','2026-01-06T00:00:00Z','2026-01-13T00:00:00Z'),
  '23514', NULL, 'the challenge must fit its season');
INSERT INTO puzivo.league_season_challenges(id,league_id,season_id,curated_puzzle_id,starts_at,ends_at,reference_ms) VALUES
  (:'challenge', :'league', :'season', :'puzzle', '2026-01-06T00:00:00Z','2026-01-07T00:00:00Z',5000),
  (gen_random_uuid(), :'league', :'overlap', :'puzzle', '2026-01-06T00:00:00Z','2026-01-07T00:00:00Z',5000),
  (gen_random_uuid(), :'foreign_league', :'independent', :'puzzle', '2026-01-06T00:00:00Z','2026-01-07T00:00:00Z',5000);
UPDATE puzivo.catalog_revisions SET rights_expires_at = '2026-01-06T12:00:00Z' WHERE asset_id = :'asset';
SELECT throws_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'season'),
  '23514', NULL, 'rights must cover the entire challenge');
UPDATE puzivo.catalog_revisions SET rights_expires_at = NULL WHERE asset_id = :'asset';
SELECT lives_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'season'), 'a licensed season can be published');
SELECT lives_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'independent'), 'another league can use the same window');
SELECT throws_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'overlap'),
  '23514', 'The season must match the current league cadence', 'publication snapshots the current cadence');
UPDATE puzivo.leagues SET cadence = 'monthly' WHERE id = :'league';
SELECT throws_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','published',:'overlap'),
  '23P01', NULL, 'overlapping published seasons conflict after a cadence change');
SELECT throws_ok(format('UPDATE puzivo.league_season_challenges SET reference_ms = 4000 WHERE id = %L', :'challenge'),
  '23514', NULL, 'published challenge scoring reference is frozen');
SELECT throws_ok(format('UPDATE puzivo.league_seasons SET state = %L WHERE id = %L','draft',:'season'),
  '23514', NULL, 'a published season cannot return to draft');
SELECT throws_ok(format('INSERT INTO puzivo.league_season_standings VALUES (%L,%L,%L,1,1,700,6000)', :'season',:'league',:'peer_member'),
  '23514', NULL, 'a running or published season cannot receive final standings');
UPDATE puzivo.league_seasons SET state = 'closed' WHERE id = :'season';
SELECT throws_ok(format('INSERT INTO puzivo.league_season_standings VALUES (%L,%L,%L,1,1,700,6000)', :'season',:'league',:'foreign_member'),
  '23503', NULL, 'cross-league member IDs cannot create standings');
SELECT lives_ok(format('INSERT INTO puzivo.league_season_standings VALUES (%L,%L,%L,1,1,700,6000)', :'season',:'league',:'peer_member'),
  'a closed season can accept a scoped rank');
UPDATE puzivo.league_seasons SET standings_finalized_at = statement_timestamp() WHERE id = :'season';
SELECT throws_ok(format('INSERT INTO puzivo.league_season_standings VALUES (%L,%L,%L,2,1,500,8000)', :'season',:'league',:'peer_member'),
  '23514', NULL, 'sealed standings reject new entries');
SELECT throws_ok(format('UPDATE puzivo.league_season_standings SET points = 999 WHERE season_id = %L', :'season'),
  '23514', NULL, 'a posted score cannot be overwritten');
SELECT throws_ok(format('UPDATE puzivo.league_season_standings SET member_id = NULL WHERE season_id = %L', :'season'),
  '23514', NULL, 'a snapshot writer cannot erase a current member attribution');
DELETE FROM puzivo.profiles WHERE id = :'peer';
SELECT is((SELECT member_id FROM puzivo.league_season_standings WHERE season_id = :'season'), NULL::uuid, 'account deletion removes the roster link');
SELECT is((SELECT points FROM puzivo.league_season_standings WHERE season_id = :'season'), 700::bigint, 'account deletion retains the anonymous rank total');

SELECT * FROM finish(true);
ROLLBACK;
