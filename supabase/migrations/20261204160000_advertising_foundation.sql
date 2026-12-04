BEGIN;

CREATE TABLE puzivo.ad_delivery_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false
);
INSERT INTO puzivo.ad_delivery_settings DEFAULT VALUES;

CREATE TABLE puzivo.ad_currency_units (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  minor_unit smallint NOT NULL CHECK (minor_unit BETWEEN 0 AND 4),
  UNIQUE (code, minor_unit)
);

-- ISO 4217 List One, published 2026-09-17. Reference only, with numeric minor units.
INSERT INTO puzivo.ad_currency_units (code, minor_unit)
SELECT code, minor_unit FROM (VALUES
  (0, 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF '
      || 'XPF'),
  (2, 'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV '
      || 'BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CNY COP COU CRC CUP '
      || 'CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD '
      || 'GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD '
      || 'KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR '
      || 'MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR '
      || 'PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP '
      || 'STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU '
      || 'UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG'),
  (3, 'BHD IQD JOD KWD LYD OMR TND'),
  (4, 'CLF UYW')
) AS units(minor_unit, codes)
CROSS JOIN LATERAL unnest(string_to_array(codes, ' ')) AS code;

CREATE TABLE puzivo.ad_advertisers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE puzivo.ad_manager_grants (
  player_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  advertiser_id uuid REFERENCES puzivo.ad_advertisers(id) ON DELETE CASCADE,
  PRIMARY KEY (player_id, advertiser_id)
);
CREATE INDEX ad_manager_grants_advertiser_idx ON puzivo.ad_manager_grants (advertiser_id);

CREATE TABLE puzivo.ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id uuid NOT NULL REFERENCES puzivo.ad_advertisers(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100 AND name = btrim(name)
    AND name ~ '[^[:space:]]' AND name !~ '[[:cntrl:]]' AND name !~ U&'[\202A-\202E\2066-\2069]'),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'review', 'active', 'paused', 'ended')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  starts_at timestamptz(3) NOT NULL,
  ends_at timestamptz(3) NOT NULL CHECK (ends_at > starts_at),
  geo_version text NOT NULL,
  geo_sealed boolean GENERATED ALWAYS AS (true) STORED,
  currency text NOT NULL,
  currency_minor_unit smallint NOT NULL,
  billing_model text NOT NULL CHECK (billing_model IN ('cpm', 'cpc', 'fixed')),
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 9223372036854775),
  total_milli_minor bigint NOT NULL CHECK (total_milli_minor BETWEEN 0 AND 9223372036854775000 AND total_milli_minor % 1000 = 0),
  daily_milli_minor bigint NOT NULL CHECK (daily_milli_minor BETWEEN 0 AND total_milli_minor AND daily_milli_minor % 1000 = 0),
  spent_milli_minor bigint NOT NULL DEFAULT 0 CHECK (spent_milli_minor >= 0),
  reserved_milli_minor bigint NOT NULL DEFAULT 0 CHECK (reserved_milli_minor BETWEEN 0 AND total_milli_minor),
  placements text[] NOT NULL CHECK (placements IN (
    ARRAY['next_level'], ARRAY['sponsored_collection'], ARRAY['next_level','sponsored_collection'])),
  priority integer NOT NULL CHECK (priority BETWEEN 0 AND 1000),
  frequency_cap integer NOT NULL CHECK (frequency_cap BETWEEN 1 AND 10),
  impression_commitment integer CHECK (impression_commitment BETWEEN 1 AND 1000000000),
  CHECK (spent_milli_minor <= total_milli_minor - reserved_milli_minor),
  CHECK (state <> 'active' OR version < 2147483647),
  FOREIGN KEY (currency, currency_minor_unit) REFERENCES puzivo.ad_currency_units(code, minor_unit) ON DELETE RESTRICT,
  FOREIGN KEY (geo_version, geo_sealed) REFERENCES puzivo.geo_versions(id, sealed) ON DELETE RESTRICT,
  UNIQUE (id, geo_version)
);
CREATE INDEX ad_campaigns_advertiser_idx ON puzivo.ad_campaigns (advertiser_id, id);
CREATE INDEX ad_campaigns_currency_idx ON puzivo.ad_campaigns (currency, currency_minor_unit);
CREATE INDEX ad_campaigns_active_window_idx ON puzivo.ad_campaigns (starts_at, ends_at) WHERE state = 'active';

CREATE TABLE puzivo.ad_campaign_countries (
  campaign_id uuid,
  geo_version text NOT NULL,
  code text,
  mode text NOT NULL CHECK (mode IN ('include', 'exclude')),
  PRIMARY KEY (campaign_id, code),
  FOREIGN KEY (campaign_id, geo_version) REFERENCES puzivo.ad_campaigns(id, geo_version) ON DELETE CASCADE,
  FOREIGN KEY (geo_version, code) REFERENCES puzivo.geo_countries(geo_version, code) ON DELETE RESTRICT
);
CREATE INDEX ad_campaign_countries_geo_idx ON puzivo.ad_campaign_countries (geo_version, code, mode, campaign_id);

CREATE TABLE puzivo.ad_campaign_receipts (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text CHECK (action IN ('create', 'patch', 'pause')),
  key_digest bytea CHECK (octet_length(key_digest) = 32),
  body_digest bytea NOT NULL CHECK (octet_length(body_digest) = 32),
  campaign_id uuid NOT NULL REFERENCES puzivo.ad_campaigns(id) ON DELETE RESTRICT,
  PRIMARY KEY (actor_id, action, key_digest)
);
CREATE INDEX ad_campaign_receipts_campaign_idx ON puzivo.ad_campaign_receipts (campaign_id);

CREATE TABLE puzivo.ad_campaign_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  campaign_id uuid NOT NULL REFERENCES puzivo.ad_campaigns(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('create', 'patch', 'pause')),
  campaign_version integer NOT NULL CHECK (campaign_version > 0),
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (campaign_id, campaign_version)
);
CREATE INDEX ad_campaign_audit_actor_idx ON puzivo.ad_campaign_audit (actor_id);

ALTER TABLE puzivo.ad_delivery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_currency_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_advertisers ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_manager_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_campaign_countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_campaign_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_campaign_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.ad_delivery_settings, puzivo.ad_currency_units, puzivo.ad_advertisers,
  puzivo.ad_manager_grants, puzivo.ad_campaigns, puzivo.ad_campaign_countries,
  puzivo.ad_campaign_receipts, puzivo.ad_campaign_audit FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE puzivo.ad_campaign_audit_id_seq FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
