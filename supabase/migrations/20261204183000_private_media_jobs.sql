BEGIN;

ALTER TABLE puzivo.private_uploads ADD CONSTRAINT private_upload_version_identity UNIQUE (id, asset_version);

CREATE TABLE puzivo.private_media_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id uuid NOT NULL,
  asset_version integer NOT NULL,
  job_type text NOT NULL CHECK (job_type IN ('sanitize','purge')),
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','complete','rejected','failed')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  available_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  lease_digest bytea CHECK (octet_length(lease_digest) = 32),
  lease_until timestamptz,
  last_error text CHECK (last_error ~ '^[a-z][a-z0-9_]{0,63}$'),
  UNIQUE (upload_id, asset_version, job_type),
  CHECK ((state = 'running') = (lease_digest IS NOT NULL AND lease_until IS NOT NULL)),
  CHECK ((lease_digest IS NULL) = (lease_until IS NULL)),
  CHECK (state <> 'queued' OR attempts < 5),
  CHECK (state <> 'rejected' OR job_type = 'sanitize'),
  CHECK (state NOT IN ('rejected','failed') OR last_error IS NOT NULL),
  FOREIGN KEY (upload_id, asset_version) REFERENCES puzivo.private_uploads(id, asset_version) ON DELETE CASCADE
);
CREATE INDEX private_media_jobs_ready_idx ON puzivo.private_media_jobs (available_at,id) WHERE state = 'queued';
CREATE INDEX private_media_jobs_lease_idx ON puzivo.private_media_jobs (lease_until,id) WHERE state = 'running';

CREATE TABLE puzivo.private_media_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id uuid NOT NULL,
  asset_version integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('master','thumbnail')),
  width integer NOT NULL CHECK (width BETWEEN 2 AND 8192),
  height integer NOT NULL CHECK (height BETWEEN 3 AND 12288 AND width * 3 = height * 2),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 10485760),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  object_key text NOT NULL UNIQUE CHECK (object_key = 'private/' || upload_id::text || '/' || asset_version::text || '/' || kind || '/' || sha256 || '.webp'),
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  purged_at timestamptz CHECK (purged_at >= recorded_at),
  UNIQUE (upload_id, asset_version, kind),
  FOREIGN KEY (upload_id, asset_version) REFERENCES puzivo.private_uploads(id, asset_version) ON DELETE CASCADE
);

CREATE FUNCTION puzivo.protect_private_media_job()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  now_at timestamptz := clock_timestamp();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'queued' OR NEW.attempts <> 0 THEN RAISE EXCEPTION 'Media jobs start queued' USING ERRCODE = '23514'; END IF;
    RETURN NEW;
  END IF;
  IF ROW(NEW.id, NEW.upload_id, NEW.asset_version, NEW.job_type) IS DISTINCT FROM ROW(OLD.id, OLD.upload_id, OLD.asset_version, OLD.job_type)
    THEN RAISE EXCEPTION 'Media job identity is immutable' USING ERRCODE = '23514'; END IF;
  IF OLD.state = 'queued' AND NEW.state = 'running' THEN
    IF OLD.available_at > now_at OR NEW.available_at <> OLD.available_at OR NEW.attempts <> OLD.attempts + 1
       OR NEW.lease_until IS NULL OR NEW.lease_until <= now_at OR NEW.lease_until > now_at + interval '15 minutes'
      THEN RAISE EXCEPTION 'Media job cannot acquire this lease' USING ERRCODE = '23514'; END IF;
    PERFORM 1 FROM puzivo.private_uploads WHERE id = NEW.upload_id AND asset_version = NEW.asset_version
      AND CASE NEW.job_type WHEN 'sanitize' THEN state = 'quarantined' AND expires_at > now_at
        ELSE state IN ('rejected','withdrawn') OR expires_at <= now_at END FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Upload is unavailable for this media job' USING ERRCODE = '23514'; END IF;
  ELSIF OLD.state = 'running' AND NEW.state IN ('queued','complete','rejected','failed') THEN
    IF NEW.attempts <> OLD.attempts OR (NEW.state = 'queued' AND NEW.available_at <= now_at)
       OR (NEW.state IN ('complete','rejected') AND OLD.lease_until <= now_at)
      THEN RAISE EXCEPTION 'Invalid media job completion or retry' USING ERRCODE = '23514'; END IF;
    IF NEW.job_type = 'sanitize' AND NEW.state IN ('complete','rejected') THEN
      PERFORM 1 FROM puzivo.private_uploads WHERE id = NEW.upload_id AND asset_version = NEW.asset_version
        AND state = 'quarantined' AND expires_at > now_at FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Upload is unavailable for media processing' USING ERRCODE = '23514'; END IF;
    END IF;
    IF NEW.state = 'complete' AND (
      (NEW.job_type = 'sanitize' AND 2 <> (SELECT count(*) FROM puzivo.private_media_variants
        WHERE upload_id = NEW.upload_id AND asset_version = NEW.asset_version AND purged_at IS NULL))
      OR (NEW.job_type = 'purge' AND EXISTS (SELECT 1 FROM puzivo.private_media_variants
        WHERE upload_id = NEW.upload_id AND asset_version = NEW.asset_version AND purged_at IS NULL))
    ) THEN RAISE EXCEPTION 'Media job work products are incomplete' USING ERRCODE = '23514'; END IF;
  ELSE RAISE EXCEPTION 'Invalid media job state transition' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER private_media_jobs_lifecycle BEFORE INSERT OR UPDATE ON puzivo.private_media_jobs
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_private_media_job();

CREATE FUNCTION puzivo.protect_private_media_variant()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.purged_at IS NULL THEN RAISE EXCEPTION 'Live private media cannot be removed from the registry' USING ERRCODE = '23514'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.purged_at IS NOT NULL THEN RAISE EXCEPTION 'New media must be available under a sanitize lease' USING ERRCODE = '23514'; END IF;
    PERFORM 1 FROM puzivo.private_media_jobs AS j JOIN puzivo.private_uploads AS u ON u.id = j.upload_id AND u.asset_version = j.asset_version
    WHERE j.upload_id = NEW.upload_id AND j.asset_version = NEW.asset_version AND j.job_type = 'sanitize' AND j.state = 'running'
      AND j.lease_until > clock_timestamp() AND u.state = 'quarantined' AND u.expires_at > clock_timestamp() FOR SHARE OF j, u;
  ELSE
    IF OLD.purged_at IS NOT NULL OR NEW.purged_at IS NULL OR NEW.purged_at > clock_timestamp()
       OR ROW(NEW.id, NEW.upload_id, NEW.asset_version, NEW.kind, NEW.width, NEW.height, NEW.byte_size, NEW.sha256, NEW.object_key, NEW.recorded_at)
       IS DISTINCT FROM ROW(OLD.id, OLD.upload_id, OLD.asset_version, OLD.kind, OLD.width, OLD.height, OLD.byte_size, OLD.sha256, OLD.object_key, OLD.recorded_at)
      THEN RAISE EXCEPTION 'Derived media content is immutable' USING ERRCODE = '23514'; END IF;
    PERFORM 1 FROM puzivo.private_media_jobs WHERE upload_id = NEW.upload_id AND asset_version = NEW.asset_version
      AND job_type = 'purge' AND state = 'running' AND lease_until > clock_timestamp() FOR SHARE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Matching active media job lease required' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER private_media_variants_invariants BEFORE INSERT OR UPDATE OR DELETE ON puzivo.private_media_variants
  FOR EACH ROW EXECUTE FUNCTION puzivo.protect_private_media_variant();

ALTER TABLE puzivo.private_media_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.private_media_variants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.private_media_jobs, puzivo.private_media_variants FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.protect_private_media_job(), puzivo.protect_private_media_variant()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
