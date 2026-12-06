BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(11);

INSERT INTO auth.users(id, email, is_anonymous) VALUES
  ('b1300000-0000-4000-8000-000000000001', 'synthetic-admin@example.test', false),
  ('b1300000-0000-4000-8000-000000000002', null, true);
INSERT INTO puzivo.profiles(id) VALUES
  ('b1300000-0000-4000-8000-000000000001'), ('b1300000-0000-4000-8000-000000000002');

SELECT ok(puzivo.set_control_center_role('b1300000-0000-4000-8000-000000000001',
  'superadmin', true, 'Synthetic staff grant'), 'operator can provision a registered account');
SELECT ok(NOT puzivo.set_control_center_role('b1300000-0000-4000-8000-000000000001',
  'superadmin', true, 'Synthetic repeated grant'), 'repeat performs no write');
SELECT is((SELECT count(*) FROM puzivo.control_center_audit), 1::bigint, 'exactly one role-grant audit event');
SELECT throws_ok($$SELECT puzivo.set_control_center_role('b1300000-0000-4000-8000-000000000002',
  'superadmin', true, 'Invalid guest grant')$$, '22023', 'Staff account is not eligible', 'guest role cannot be provisioned');
SELECT throws_ok($$UPDATE puzivo.control_center_audit SET reason = 'rewritten'$$,
  '23514', 'Control Center audit history is append-only', 'audit update rejected');
SELECT throws_ok($$DELETE FROM puzivo.control_center_audit$$,
  '23514', 'Control Center audit history is append-only', 'audit delete rejected');
SELECT throws_ok($$TRUNCATE puzivo.control_center_audit$$,
  '23514', 'Control Center audit history is append-only', 'audit truncate rejected');
SELECT ok(NOT has_function_privilege('authenticated','puzivo.set_control_center_role(uuid,text,boolean,text)','EXECUTE')
  AND NOT has_function_privilege('anon','puzivo.set_control_center_role(uuid,text,boolean,text)','EXECUTE')
  AND NOT has_function_privilege('service_role','puzivo.set_control_center_role(uuid,text,boolean,text)','EXECUTE'),
  'API roles cannot grant staff roles');
SELECT ok(puzivo.set_control_center_role('b1300000-0000-4000-8000-000000000001',
  'superadmin', false, 'Synthetic removal'), 'operator can remove the grant');
SELECT is((SELECT count(*) FROM puzivo.control_center_grants), 0::bigint, 'revocation clears the grant immediately');
SELECT is((SELECT action FROM puzivo.control_center_audit ORDER BY event_number DESC LIMIT 1),
  'revoke', 'revocation has an immutable audit event');

SELECT * FROM finish(true);
ROLLBACK;
