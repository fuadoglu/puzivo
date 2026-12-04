BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(29);

\set advertiser 'af080000-0000-4000-8000-000000000001'
\set unrelated 'af080000-0000-4000-8000-000000000002'
\set campaign 'af080000-0000-4000-8000-000000000003'
\set image 'af080000-0000-4000-8000-000000000004'
\set foreign_image 'af080000-0000-4000-8000-000000000005'
\set expired_image 'af080000-0000-4000-8000-000000000006'
\set manager 'af080000-0000-4000-8000-000000000007'

INSERT INTO puzivo.ad_advertisers VALUES (:'advertiser', 'Local sample'), (:'unrelated', 'Other sample');
INSERT INTO puzivo.ad_campaigns(id, advertiser_id, name, starts_at, ends_at, geo_version, currency, currency_minor_unit,
  billing_model, price_minor, total_milli_minor, daily_milli_minor, placements, priority, frequency_cap)
SELECT :'campaign', :'advertiser', 'Creative fixture', now(), now() + interval '1 day', id, 'AZN', 2,
  'cpm', 1000, 10000, 10000, ARRAY['next_level'], 1, 1 FROM puzivo.geo_versions WHERE sealed LIMIT 1;
INSERT INTO puzivo.ad_destination_hosts(advertiser_id, host) VALUES
  (:'advertiser', 'sponsor.example.test'), (:'unrelated', 'other.example.test');
INSERT INTO puzivo.ad_approved_media(id, advertiser_id, object_key, sha256, license_ref, approved_at, rights_expires_at)
SELECT id::uuid, advertiser_id::uuid, 'ad-creative/' || id || '/' || repeat('a',64) || '.webp', repeat('a',64), 'fixture',
  now() - interval '2 days', CASE WHEN id = :'expired_image' THEN now() - interval '1 day' END
FROM (VALUES (:'image', :'advertiser'), (:'foreign_image', :'unrelated'), (:'expired_image', :'advertiser')) AS assets(id, advertiser_id);

SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
  ('ad_destination_hosts','ad_approved_media','ad_creative_revisions') AND relrowsecurity), 3::bigint, 'new ad tables require RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_approved_media','INSERT'), 'client cannot approve media');
SELECT ok(NOT has_table_privilege('service_role','puzivo.ad_creative_revisions','SELECT'), 'direct service role cannot read creatives');
SELECT format('INSERT INTO puzivo.ad_creative_revisions(campaign_id, advertiser_id, media_variant_id, revision, locale, destination_url)
  VALUES (%L, %L, %%L, %%s, %%L, %%L)', :'campaign', :'advertiser') AS insert_sql \gset
SELECT lives_ok(format(:'insert_sql', :'image', 1, 'en', 'https://sponsor.example.test/product'), 'approved media and destination create a draft revision');
SELECT is((SELECT destination_host FROM puzivo.ad_creative_revisions WHERE campaign_id = :'campaign'), 'sponsor.example.test', 'only the exact origin is extracted');
SELECT lives_ok(format(:'insert_sql', :'image', 1, 'az', NULL), 'a different locale can have a non-clickable revision');
SELECT throws_ok(format(:'insert_sql', :'image', 1, 'en', NULL), '23505', NULL, 'revision numbers are unique per campaign and locale');
SELECT throws_ok(format(:'insert_sql', :'foreign_image', 2, 'en', NULL), '23514', NULL, 'cross-advertiser media is rejected');
SELECT throws_ok(format(:'insert_sql', :'expired_image', 2, 'en', NULL), '23514', NULL, 'expired media is rejected');
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', 'https://other.example.test/product'), '23514', NULL, 'another advertiser cannot authorize an origin');
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', 'https://sponsor.example.test@other.example.test'), '23514', NULL, 'userinfo cannot change the approved origin');
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', 'https://sponsor.example.test/' || chr(92) || 'extra'), '23514', NULL, 'backslash destinations are rejected');
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', 'https://sponsor.example.test:444/'), '23514', NULL, 'nondefault ports cannot reuse the approved origin');
SELECT throws_ok(format('UPDATE puzivo.ad_approved_media SET license_ref = %L WHERE id = %L', 'replaced terms', :'image'),
  '23514', NULL, 'approved provenance is immutable');
SELECT throws_ok(format('UPDATE puzivo.ad_creative_revisions SET destination_url = NULL WHERE campaign_id = %L', :'campaign'),
  '23514', NULL, 'creative revisions cannot be changed');
UPDATE puzivo.ad_destination_hosts SET revoked_at = statement_timestamp() WHERE advertiser_id = :'advertiser';
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', 'https://sponsor.example.test/?query=a'), '23514', NULL, 'revoked origin cannot be used for a new revision');
UPDATE puzivo.ad_approved_media SET revoked_at = statement_timestamp() WHERE id = :'image';
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', NULL), '23514', NULL, 'revoked media cannot make a new non-clickable revision');
UPDATE puzivo.ad_campaigns SET state = 'active' WHERE id = :'campaign';
SELECT throws_ok(format(:'insert_sql', :'image', 2, 'en', NULL), '23514', 'Creative revisions require an editable campaign', 'an active campaign cannot gain a new creative revision');
SELECT ok(NOT (SELECT enabled FROM puzivo.ad_delivery_settings WHERE singleton) AND
  NOT (SELECT enabled FROM puzivo.private_sharing_settings WHERE singleton), 'both product gates remain off');

UPDATE puzivo.ad_campaigns SET state = 'draft' WHERE id = :'campaign';
UPDATE puzivo.ad_approved_media SET revoked_at = NULL WHERE id = :'image';
INSERT INTO auth.users(id) VALUES (:'manager');
INSERT INTO puzivo.profiles(id) VALUES (:'manager');
INSERT INTO puzivo.ad_manager_grants VALUES (:'manager', :'advertiser');
SELECT jsonb_build_object('mediaVariantId', :'image', 'locale', 'en', 'destinationUrl', NULL) AS creative \gset
SELECT ok(NOT has_function_privilege('anon','public.puzivo_ad_create_creative(uuid,jsonb,text)','EXECUTE'), 'anonymous role cannot create creative drafts');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_creative_audit','UPDATE'), 'player role cannot change creative audit records');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'manager', 'aal', 'aal1', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative', 'create') ->> 'status', '403', 'direct creative RPC requires MFA');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'manager', 'aal', 'aal2', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative', 'create') -> 'body' ->> 'revision', '2', 'MFA manager allocates the next locale revision');
SELECT public.puzivo_ad_create_creative(:'campaign', :'creative', 'create') -> 'body' ->> 'id' AS created \gset
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative', 'create') -> 'body' ->> 'id', :'created', 'a matching retry returns its first revision');
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative'::jsonb || '{"locale":"az"}', 'create') ->> 'status',
  '409', 'a mismatched retry conflicts');
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative'::jsonb || '{"approved":true}', 'injected') ->> 'status',
  '400', 'clients cannot submit creative approval');
RESET ROLE;
SELECT is((SELECT count(*) FROM puzivo.ad_creative_audit WHERE actor_id = :'manager'), 1::bigint, 'a successful creation writes one audit row');
UPDATE puzivo.ad_creative_write_limits SET attempts = 30, window_start = clock_timestamp() + interval '1 minute' WHERE actor_id = :'manager';
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative', 'fresh') ->> 'status', '429', 'fresh writes stop at the account quota');
SELECT is(public.puzivo_ad_create_creative(:'campaign', :'creative', 'create') -> 'body' ->> 'id', :'created', 'existing receipts survive the write quota');
RESET ROLE;

SELECT * FROM finish(true);
ROLLBACK;
