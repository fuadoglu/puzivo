BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(3);

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace
  AND relkind IN ('r','p') AND NOT relrowsecurity), 0::bigint, 'every application table enables RLS');
SELECT ok(NOT has_schema_privilege('anon','puzivo','USAGE') AND NOT has_schema_privilege('authenticated','puzivo','USAGE') AND
  NOT has_schema_privilege('service_role','puzivo','USAGE'), 'API roles cannot address the internal data schema');
SELECT is((SELECT count(*) FROM pg_proc WHERE pronamespace IN ('puzivo'::regnamespace,'puzivo_rpc'::regnamespace)
  AND prosecdef AND NOT coalesce(proconfig && ARRAY['search_path=""','search_path=pg_catalog'], false)),
  0::bigint, 'privileged application RPCs use a fixed trusted search path');

SELECT * FROM finish(true);
ROLLBACK;
