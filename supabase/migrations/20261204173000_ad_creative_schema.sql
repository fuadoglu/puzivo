BEGIN;

ALTER TABLE puzivo.ad_campaigns ADD CONSTRAINT ad_campaigns_creative_scope UNIQUE (id, advertiser_id);

CREATE TABLE puzivo.ad_destination_hosts (
  advertiser_id uuid REFERENCES puzivo.ad_advertisers(id) ON DELETE RESTRICT,
  host text CHECK (char_length(host) <= 253 AND host ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$'),
  approved_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  revoked_at timestamptz CHECK (revoked_at >= approved_at),
  PRIMARY KEY (advertiser_id, host)
);

CREATE TABLE puzivo.ad_approved_media (
  id uuid PRIMARY KEY,
  advertiser_id uuid NOT NULL REFERENCES puzivo.ad_advertisers(id) ON DELETE RESTRICT,
  object_key text NOT NULL UNIQUE CHECK (object_key = 'ad-creative/' || id::text || '/' || sha256 || '.webp'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  license_ref text NOT NULL CHECK (char_length(license_ref) BETWEEN 1 AND 120 AND btrim(license_ref) <> ''),
  approved_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  rights_expires_at timestamptz CHECK (rights_expires_at > approved_at),
  revoked_at timestamptz CHECK (revoked_at >= approved_at),
  UNIQUE (id, advertiser_id)
);
CREATE INDEX ad_approved_media_advertiser_idx ON puzivo.ad_approved_media (advertiser_id);

CREATE FUNCTION puzivo.ad_destination_host(url text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT substring(url FROM '^https://([a-z0-9.-]+)($|/|\?)');
$$;

CREATE TABLE puzivo.ad_creative_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  advertiser_id uuid NOT NULL,
  media_variant_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  locale text NOT NULL CHECK (char_length(locale) <= 35 AND locale ~ '^[a-z]{2,8}(-[A-Za-z0-9]{1,8})*$'),
  destination_url text,
  destination_host text GENERATED ALWAYS AS (puzivo.ad_destination_host(destination_url)) STORED,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK (destination_url IS NULL OR (
    destination_host IS NOT NULL AND octet_length(destination_url) <= 2048 AND destination_url !~ '[[:space:][:cntrl:]#\\]'
  )),
  UNIQUE (campaign_id, locale, revision),
  FOREIGN KEY (campaign_id, advertiser_id) REFERENCES puzivo.ad_campaigns(id, advertiser_id) ON DELETE RESTRICT,
  FOREIGN KEY (media_variant_id, advertiser_id) REFERENCES puzivo.ad_approved_media(id, advertiser_id) ON DELETE RESTRICT,
  FOREIGN KEY (advertiser_id, destination_host) REFERENCES puzivo.ad_destination_hosts(advertiser_id, host) ON DELETE RESTRICT
);
CREATE INDEX ad_creative_media_idx ON puzivo.ad_creative_revisions (media_variant_id);
CREATE INDEX ad_creative_destination_idx ON puzivo.ad_creative_revisions (advertiser_id, destination_host) WHERE destination_host IS NOT NULL;

CREATE FUNCTION puzivo.enforce_ad_creative_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  campaign_state text;
  click_host text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Creative revisions are immutable' USING ERRCODE = '23514';
  END IF;
  SELECT state INTO campaign_state FROM puzivo.ad_campaigns
    WHERE id = NEW.campaign_id AND advertiser_id = NEW.advertiser_id FOR SHARE;
  IF NOT FOUND OR campaign_state NOT IN ('draft','review') THEN
    RAISE EXCEPTION 'Creative revisions require an editable campaign' USING ERRCODE = '23514';
  END IF;
  PERFORM 1 FROM puzivo.ad_approved_media WHERE id = NEW.media_variant_id AND advertiser_id = NEW.advertiser_id
    AND approved_at <= statement_timestamp() AND revoked_at IS NULL
    AND (rights_expires_at IS NULL OR rights_expires_at > statement_timestamp()) FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Creative revisions require current advertiser media rights' USING ERRCODE = '23514';
  END IF;
  click_host := puzivo.ad_destination_host(NEW.destination_url);
  IF click_host IS NOT NULL THEN
    PERFORM 1 FROM puzivo.ad_destination_hosts WHERE advertiser_id = NEW.advertiser_id AND host = click_host
      AND approved_at <= statement_timestamp() AND revoked_at IS NULL FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Creative revisions require a current advertiser destination approval' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ad_creative_revision_guard BEFORE INSERT OR UPDATE ON puzivo.ad_creative_revisions
  FOR EACH ROW EXECUTE FUNCTION puzivo.enforce_ad_creative_revision();

CREATE FUNCTION puzivo.enforce_ad_media_approval()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF ROW(NEW.id, NEW.advertiser_id, NEW.object_key, NEW.sha256, NEW.license_ref, NEW.approved_at, NEW.rights_expires_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.advertiser_id, OLD.object_key, OLD.sha256, OLD.license_ref, OLD.approved_at, OLD.rights_expires_at)
    THEN RAISE EXCEPTION 'Ad media provenance is immutable' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ad_media_approval_guard BEFORE UPDATE ON puzivo.ad_approved_media
  FOR EACH ROW EXECUTE FUNCTION puzivo.enforce_ad_media_approval();

ALTER TABLE puzivo.ad_destination_hosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_approved_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.ad_creative_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.ad_destination_hosts, puzivo.ad_approved_media, puzivo.ad_creative_revisions
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.enforce_ad_creative_revision(), puzivo.enforce_ad_media_approval(),
  puzivo.ad_destination_host(text) FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
