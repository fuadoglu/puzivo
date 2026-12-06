BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(6);

SELECT is(
  (SELECT jsonb_agg(jsonb_build_array(c.relname::text,
      has_table_privilege('anon',c.oid,'SELECT'),
      has_table_privilege('authenticated',c.oid,'SELECT'),
      has_table_privilege('service_role',c.oid,'SELECT')) ORDER BY c.relname::text COLLATE "C")
    FROM pg_class AS c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'v'
      AND starts_with(c.relname,'puzivo_')),
  (SELECT jsonb_agg(jsonb_build_array(name,anon_read,player_read,service_read) ORDER BY name COLLATE "C") FROM (VALUES
      ('puzivo_bootstrap_public',true,true,false), ('puzivo_catalog_public',true,true,false),
      ('puzivo_challenges_self',false,true,false), ('puzivo_countries_public',true,true,false),
      ('puzivo_profile_self',false,true,false), ('puzivo_session_results_self',false,true,false)
    ) AS expected(name,anon_read,player_read,service_read)),
  'every public projection has an explicit role allowlist');

SELECT is(
  (SELECT jsonb_agg(jsonb_build_array(p.proname::text,
      has_function_privilege('anon',p.oid,'EXECUTE'),
      has_function_privilege('authenticated',p.oid,'EXECUTE'),
      has_function_privilege('service_role',p.oid,'EXECUTE')) ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc AS p WHERE p.pronamespace = 'public'::regnamespace
      AND starts_with(p.proname,'puzivo_')),
  (SELECT jsonb_agg(jsonb_build_array(name,anon_execute,player_execute,service_execute) ORDER BY name COLLATE "C") FROM (VALUES
      ('puzivo_ad_campaign_action',false,true,false), ('puzivo_ad_create_creative',false,true,false),
      ('puzivo_ad_delivery',false,true,false), ('puzivo_catalog_manifest',true,true,false),
      ('puzivo_catalog_object_allowed',true,true,false), ('puzivo_catalog_publication_command',false,true,false),
      ('puzivo_control_center_read',false,true,false), ('puzivo_identity_bootstrap',false,true,false),
      ('puzivo_league_action',false,true,false), ('puzivo_moderation_action',false,true,false),
      ('puzivo_official_transaction',false,false,true), ('puzivo_private_sharing',false,true,false),
      ('puzivo_update_profile',false,true,false)
    ) AS expected(name,anon_execute,player_execute,service_execute)),
  'every exposed RPC has an explicit execute allowlist');

SELECT is((SELECT count(*) FROM pg_class AS c CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS roles(name)
  WHERE c.relnamespace IN ('puzivo'::regnamespace,'public'::regnamespace) AND starts_with(c.relname, 'puzivo_')
    AND c.relkind IN ('r','p','v') AND has_table_privilege(roles.name,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')),
  0::bigint, 'API roles cannot directly mutate public application projections');
SELECT is((SELECT count(*) FROM pg_class AS c CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS roles(name)
  WHERE c.relnamespace = 'puzivo'::regnamespace AND c.relkind IN ('r','p')
    AND has_table_privilege(roles.name,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')),
  0::bigint, 'API roles cannot directly mutate internal application tables');
SELECT is((SELECT count(*) FROM (VALUES
  ('puzivo.official_sessions','nonce_hash'), ('puzivo.league_invites','token_hash'),
  ('puzivo.private_puzzle_invites','token_hash'), ('puzivo.ad_direct_decisions','token_digest'),
  ('puzivo.private_media_variants','object_key'), ('puzivo.account_deletions','receipt_hash'),
  ('puzivo.ranking_country_history','country'), ('puzivo.official_submissions','replay_digest'),
  ('puzivo.catalog_publication_receipts','reviewer'), ('puzivo.catalog_publication_events','idempotency_key')
) AS protected(relation_name,column_name) CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS roles(name)
  WHERE has_column_privilege(roles.name,protected.relation_name,protected.column_name,'SELECT')),
  0::bigint, 'API roles cannot read protected replay, invite, geography and object data');
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'v'
  AND starts_with(relname,'puzivo_') AND NOT coalesce(reloptions @> ARRAY['security_invoker=true'],false)),
  0::bigint, 'application projections retain caller RLS');

SELECT * FROM finish(true);
ROLLBACK;
