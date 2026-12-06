BEGIN;

INSERT INTO auth.users(id) VALUES
  ('af060000-0000-4000-8000-000000000001'),
  ('af060000-0000-4000-8000-000000000002');
INSERT INTO puzivo.profiles(id, access_state)
  VALUES ('af060000-0000-4000-8000-000000000001', 'deleting');
INSERT INTO puzivo.account_deletions(id, profile_id, receipt_hash, receipt_expires_at)
  VALUES ('af060000-0000-4000-8000-000000000003', 'af060000-0000-4000-8000-000000000001',
    sha256(convert_to('restore-test-receipt', 'UTF8')), statement_timestamp() + interval '1 day');
INSERT INTO puzivo.leagues(id, owner_id, name, cadence)
  VALUES ('af060000-0000-4000-8000-000000000004', '77777777-7777-4777-8777-777777777777', 'Restore fixture', 'monthly');
INSERT INTO puzivo.league_members(league_id, player_id, role)
  VALUES ('af060000-0000-4000-8000-000000000004', '77777777-7777-4777-8777-777777777777', 'owner');

COMMIT;
