BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(15);
\set actor 'af130000-0000-4000-8000-000000000001'
\set other 'af130000-0000-4000-8000-000000000002'
\set event 'af130000-0000-4000-8000-000000000003'
INSERT INTO auth.users(id) VALUES (:'actor'), (:'other');
INSERT INTO puzivo.profiles(id,locale) VALUES (:'actor','en'), (:'other','az');
SELECT geo_version AS version FROM puzivo.client_config WHERE singleton \gset

SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'puzivo.ranking_country_history'::regclass), 'history is private by default');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ranking_country_history','INSERT'), 'players cannot assign their own ranking country');
SELECT ok(NOT has_table_privilege('service_role','puzivo.ranking_country_history','SELECT'), 'broad service table access is denied');
SELECT throws_ok(format('INSERT INTO puzivo.ranking_country_history(player_id,action,country,geo_version) VALUES (%L,%L,%L,%L)',
  :'actor','confirmed','ZZ',:'version'), '23503', NULL, 'unknown country cannot enter a sealed snapshot');
SELECT throws_ok(format('INSERT INTO puzivo.ranking_country_history(player_id,action,country,geo_version) VALUES (%L,%L,%L,%L)',
  :'actor','confirmed','AZ','old-version'), '23514', NULL, 'first assignment must cite the current dataset');
INSERT INTO puzivo.ranking_country_history(id,player_id,action,country,geo_version,previous_country)
  VALUES (:'event',:'actor','confirmed','AZ',:'version','GB');
SELECT is((SELECT ranking_country FROM puzivo.profiles WHERE id = :'actor'), 'AZ'::varchar, 'first confirmed country updates the profile');
SELECT is((SELECT locale FROM puzivo.profiles WHERE id = :'actor'), 'en'::varchar, 'rank country does not alter locale');
SELECT is((SELECT previous_country FROM puzivo.ranking_country_history WHERE id = :'event'), NULL::text, 'prior value is captured from the locked profile');
INSERT INTO puzivo.ranking_country_history(id,player_id,action,country,geo_version)
  VALUES (:'event',:'other','confirmed','AZ',:'version') ON CONFLICT DO NOTHING;
SELECT is((SELECT ranking_country FROM puzivo.profiles WHERE id = :'other'), NULL::varchar, 'an ignored duplicate cannot update a different profile');
SELECT throws_ok(format('INSERT INTO puzivo.ranking_country_history(player_id,action,country,geo_version) VALUES (%L,%L,%L,%L)',
  :'actor','confirmed','GB',:'version'), '23514', NULL, 'changing country within 30 days is rejected');
INSERT INTO puzivo.ranking_country_history(player_id,action,country,geo_version) VALUES (:'actor','withdrawn',NULL,:'version');
SELECT is((SELECT ranking_country FROM puzivo.profiles WHERE id = :'actor'), NULL::varchar, 'withdrawal restores the world-only profile immediately');
SELECT throws_ok(format('INSERT INTO puzivo.ranking_country_history(player_id,action,country,geo_version,recorded_at) VALUES (%L,%L,%L,%L,%L)',
  :'actor','confirmed','GB',:'version','2020-01-01T00:00:00Z'), '23514', NULL, 'withdrawal and a forged timestamp cannot bypass cooldown');
SELECT throws_ok(format('UPDATE puzivo.ranking_country_history SET country = %L WHERE id = %L','GB',:'event'),
  '23514', NULL, 'existing events cannot be changed');
SELECT throws_ok(format('DELETE FROM puzivo.ranking_country_history WHERE id = %L',:'event'), '23514', NULL, 'history cannot be individually erased');
DELETE FROM puzivo.profiles WHERE id = :'actor';
SELECT is((SELECT count(*) FROM puzivo.ranking_country_history WHERE player_id = :'actor'), 0::bigint, 'account deletion removes identifying geography history');
SELECT * FROM finish(true);
ROLLBACK;
