UPDATE puzivo.profiles SET ranking_country = 'AZ' WHERE id = '77777777-7777-4777-8777-777777777777';
INSERT INTO puzivo.catalog_revisions(asset_id,version,sha256,width,height,source_url,license_key,credit,worldwide,state,published_at,rights_expires_at)
VALUES ('af110000-0000-4000-8000-000000000001', 1, repeat('a',64),960,1440,'https://example.test/score','fixture','fixture',true,
  'published','2026-01-01T00:00:00Z','2026-01-03T00:00:00Z');
INSERT INTO puzivo.official_puzzles VALUES
  ('af110000-0000-4000-8000-000000000002','af110000-0000-4000-8000-000000000001',1,'2x3',19,'xorshift32-fy-v1','ranked-v1');
INSERT INTO puzivo.official_challenges(id,puzzle_id,starts_at,ends_at,reference_ms,state)
VALUES ('af110000-0000-4000-8000-000000000003','af110000-0000-4000-8000-000000000002',
  '2026-01-02T00:00:00Z','2026-01-03T00:00:00Z',5000,'published');
INSERT INTO puzivo.official_sessions(id,player_id,challenge_id,nonce_hash,started_at,expires_at)
VALUES ('af110000-0000-4000-8000-000000000004','77777777-7777-4777-8777-777777777777','af110000-0000-4000-8000-000000000003',
  encode(sha256(convert_to('populated-score-upgrade-fixture','UTF8')), 'hex'),'2026-01-02T01:00:00Z','2026-01-02T01:10:00Z');
INSERT INTO puzivo.official_results(id,session_id,status,elapsed_ms,points,transposition_cost)
VALUES ('af110000-0000-4000-8000-000000000005','af110000-0000-4000-8000-000000000004','accepted',8169,612,6);
