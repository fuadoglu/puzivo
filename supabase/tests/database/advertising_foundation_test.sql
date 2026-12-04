BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(36);

\set manager 'ad430000-0000-4000-8000-000000000001'
\set outsider 'ad430000-0000-4000-8000-000000000002'
\set advertiser 'ad430000-0000-4000-8000-000000000011'
\set foreign_advertiser 'ad430000-0000-4000-8000-000000000012'

INSERT INTO auth.users(id) VALUES (:'manager'), (:'outsider');
INSERT INTO puzivo.profiles(id) VALUES (:'manager'), (:'outsider');
INSERT INTO puzivo.ad_advertisers VALUES (:'advertiser', 'Local advertiser'), (:'foreign_advertiser', 'Other advertiser');
INSERT INTO puzivo.ad_manager_grants VALUES (:'manager', :'advertiser');

SELECT is((SELECT enabled FROM puzivo.ad_delivery_settings WHERE singleton), false, 'delivery is disabled by default');
SELECT is((SELECT enabled FROM puzivo.private_sharing_settings WHERE singleton), false, 'photo sharing remains disabled');
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace AND relname IN
 ('ad_delivery_settings','ad_currency_units','ad_advertisers','ad_manager_grants','ad_campaigns','ad_campaign_countries',
 'ad_campaign_receipts','ad_campaign_audit') AND relrowsecurity), 8::bigint, 'all advertising tables enable RLS');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_manager_grants','INSERT'), 'authenticated clients cannot grant roles');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_campaign_audit','UPDATE'), 'authenticated clients cannot change audit history');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.ad_campaigns','SELECT'), 'authenticated clients cannot read campaign tables');
SELECT ok(NOT has_function_privilege('anon','public.puzivo_ad_delivery()','EXECUTE'), 'public callers cannot invoke delivery RPC');
SELECT ok(NOT has_function_privilege('service_role','public.puzivo_ad_campaign_action(text,jsonb,text)','EXECUTE'),
  'service role has no player campaign RPC grant');
SELECT is((SELECT minor_unit FROM puzivo.ad_currency_units WHERE code = 'KWD'), 3::smallint, 'three-digit ISO minor units are preserved');
SELECT is((SELECT minor_unit FROM puzivo.ad_currency_units WHERE code = 'JPY'), 0::smallint, 'zero-digit ISO minor units are preserved');
SELECT is((SELECT count(*) FROM puzivo.ad_currency_units), 165::bigint, 'technical ISO reference includes all entries with numeric units');

SELECT jsonb_build_object('advertiserId', :'advertiser', 'name', 'Local draft',
  'billing', '{"model":"cpc","priceMinor":"9223372036854775","currency":"AZN"}'::jsonb,
  'includeCountries', '["AZ","US"]'::jsonb, 'excludeCountries', '["FR"]'::jsonb,
  'startsAt', '2026-12-04T08:00:00.000Z', 'endsAt', '2026-12-07T08:00:00.000Z',
  'totalBudgetMinor', '9223372036854775', 'dailyBudgetMinor', '400',
  'placements', '["next_level"]'::jsonb, 'priority', 10, 'frequencyCap', 2, 'impressionCommitment', NULL) AS draft \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'manager', 'aal', 'aal1', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign', :'draft'::jsonb), 'aal1') ->> 'status',
  '403', 'an assigned manager requires MFA even when calling the RPC directly');
SELECT is(public.puzivo_ad_delivery() ->> 'status', '204', 'signed player gets no fill while delivery is disabled');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'outsider', 'aal', 'aal2', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_campaign_action('list', '{"after":null}', NULL) ->> 'status', '403', 'MFA alone does not grant campaign access');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'manager', 'aal', 'aal2', 'is_anonymous', true)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_campaign_action('list', '{"after":null}', NULL) ->> 'status', '403', 'anonymous accounts cannot manage campaigns');
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'manager', 'aal', 'aal2', 'is_anonymous', false)::text, true) AS claim \gset
SELECT is(public.puzivo_ad_campaign_action('create', '{"campaign":{"billing":false}}', 'malformed') ->> 'status',
  '400', 'malformed direct payload fails before manipulating JSON fields');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || jsonb_build_object('advertiserId', :'foreign_advertiser')), 'foreign') ->> 'status', '404',
  'a scoped manager cannot create for a different advertiser');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || '{"totalBudgetMinor":"9223372036854776"}'::jsonb), 'over') ->> 'status', '400',
  'overflow is rejected before conversion');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || '{"totalBudgetMinor":"399"}'::jsonb), 'daily') ->> 'status', '400',
  'daily cap cannot exceed the lifetime cap');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || '{"includeCountries":["AZ","ZZ"]}'::jsonb), 'unknown-geo') ->> 'status', '400',
  'unknown countries are rejected');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || '{"excludeCountries":["AZ"]}'::jsonb), 'duplicate-geo') ->> 'status', '400',
  'the same country cannot be both included and excluded');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign',
  :'draft'::jsonb || '{"billing":{"model":"cpc","priceMinor":"12","currency":"XXX"}}'::jsonb), 'unknown-currency') ->> 'status',
  '400', 'currencies without a numeric ISO minor unit are rejected');
SELECT public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign', :'draft'::jsonb), 'create')
  -> 'body' ->> 'id' AS campaign \gset
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign', :'draft'::jsonb), 'create')
  -> 'body' ->> 'id', :'campaign', 'same key reuses a campaign');
SELECT is(public.puzivo_ad_campaign_action('create', jsonb_build_object('campaign', :'draft'::jsonb || '{"priority":99}'), 'create')
  ->> 'status', '409', 'a changed payload cannot reuse the key');
SELECT is(public.puzivo_ad_campaign_action('list', '{"after":null}', NULL)
  -> 'body' -> 0 ->> 'budgetMinor', '9223372036854775', 'read preserves exact minor units beyond JS safe integers');
SELECT is(public.puzivo_ad_campaign_action('patch', jsonb_build_object('id', :'campaign', 'changes',
  '{"expectedVersion":1,"name":"Reviewed draft","includeCountries":["JP"]}'::jsonb), 'edit') ->> 'status',
  '200', 'the assigned manager can edit a versioned draft');
SELECT is(public.puzivo_ad_campaign_action('patch', jsonb_build_object('id', :'campaign', 'changes',
  '{"expectedVersion":1,"name":"New stale edit"}'::jsonb), 'stale') ->> 'status', '409', 'stale draft edits conflict');
SELECT is(public.puzivo_ad_campaign_action('patch', jsonb_build_object('id', :'campaign', 'changes',
  '{"expectedVersion":2,"billing":{"model":"cpm"}}'::jsonb), 'change-price') ->> 'status', '400', 'draft patches cannot change billing terms');
SELECT is(public.puzivo_ad_campaign_action('pause', jsonb_build_object('id', :'campaign'), 'pause-draft')
  ->> 'status', '409', 'drafts cannot be paused');
RESET ROLE;

SELECT is((SELECT total_milli_minor FROM puzivo.ad_campaigns WHERE id = :'campaign'), 9223372036854775000::bigint,
  'the largest valid total converts to exact thousandths');
SELECT is((SELECT string_agg(mode || ':' || code, ',' ORDER BY code) FROM puzivo.ad_campaign_countries WHERE campaign_id = :'campaign'),
  'exclude:FR,include:JP', 'a partial geo patch preserves exclusions');
SELECT throws_ok(format('UPDATE puzivo.ad_campaigns SET reserved_milli_minor = total_milli_minor - 1, spent_milli_minor = 2 WHERE id = %L',
  :'campaign'), '23514', NULL, 'spend plus reservations cannot overshoot the cap');
UPDATE puzivo.ad_campaigns SET state = 'active' WHERE id = :'campaign';
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_ad_campaign_action('pause', jsonb_build_object('id', :'campaign'), 'pause') ->> 'status',
  '200', 'emergency pause is allowed while delivery is disabled');
SELECT is(public.puzivo_ad_campaign_action('pause', jsonb_build_object('id', :'campaign'), 'pause-again') ->> 'status',
  '200', 'an already paused campaign is acknowledged');
RESET ROLE;
SELECT is((SELECT count(*) FROM puzivo.ad_campaign_audit WHERE campaign_id = :'campaign'), 3::bigint,
  'only create, successful edit and one pause append audit records');
UPDATE puzivo.ad_delivery_settings SET enabled = true;
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_ad_delivery() ->> 'status', '503', 'an enabled flag cannot bypass missing delivery prerequisites');
RESET ROLE;
SELECT * FROM finish(true);
ROLLBACK;
