\set advertiser 'af090000-0000-4000-8000-000000000001'
\set campaign 'af090000-0000-4000-8000-000000000002'
\set media 'af090000-0000-4000-8000-000000000003'
\set creative 'af090000-0000-4000-8000-000000000004'

INSERT INTO puzivo.ad_advertisers VALUES (:'advertiser', 'Accounting fixture');
INSERT INTO puzivo.ad_campaigns(id, advertiser_id, name, starts_at, ends_at, geo_version, currency, currency_minor_unit,
  billing_model, price_minor, total_milli_minor, daily_milli_minor, placements, priority, frequency_cap)
SELECT :'campaign', :'advertiser', 'Accounting fixture', now() - interval '1 hour', now() + interval '1 day', geo_version,
  'AZN', 2, 'cpm', 667, 3000, 1000, ARRAY['next_level'], 1, 1 FROM puzivo.client_config WHERE singleton;
INSERT INTO puzivo.ad_approved_media(id, advertiser_id, object_key, sha256, license_ref)
VALUES (:'media', :'advertiser', 'ad-creative/' || :'media' || '/' || repeat('a',64) || '.webp', repeat('a',64), 'fixture');
INSERT INTO puzivo.ad_creative_revisions(id, campaign_id, advertiser_id, media_variant_id, revision, locale)
VALUES (:'creative', :'campaign', :'advertiser', :'media', 1, 'en');
UPDATE puzivo.ad_campaigns SET state = 'active' WHERE id = :'campaign';
INSERT INTO puzivo.ad_daily_balances (campaign_id, budget_day, budget_milli_minor)
VALUES (:'campaign', (now() AT TIME ZONE 'UTC')::date, 1000);
