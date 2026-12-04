BEGIN;

ALTER TABLE puzivo.profiles
  ADD COLUMN access_state text NOT NULL DEFAULT 'active'
  CHECK (access_state IN ('active', 'deleting'));

CREATE TABLE puzivo.account_deletions (
  id uuid PRIMARY KEY,
  profile_id uuid UNIQUE REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'processing', 'complete')),
  receipt_hash bytea NOT NULL UNIQUE CHECK (octet_length(receipt_hash) = 32),
  requested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  receipt_expires_at timestamptz NOT NULL CHECK (receipt_expires_at > requested_at),
  completed_at timestamptz CHECK (completed_at >= requested_at),
  CHECK ((state = 'complete') = (completed_at IS NOT NULL)),
  CHECK (state = 'complete' OR profile_id IS NOT NULL)
);

CREATE INDEX account_deletions_pending_idx
  ON puzivo.account_deletions (requested_at, id)
  WHERE state IN ('pending', 'processing');

CREATE TABLE puzivo.account_exports (
  id uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'ready', 'failed', 'expired')),
  artifact_key varchar(1024) CHECK (length(artifact_key) > 0),
  requested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  artifact_expires_at timestamptz CHECK (artifact_expires_at > requested_at),
  CHECK ((state = 'ready') = (artifact_key IS NOT NULL)),
  CHECK ((state = 'ready') = (artifact_expires_at IS NOT NULL))
);

CREATE INDEX account_exports_profile_idx ON puzivo.account_exports (profile_id, requested_at);

ALTER TABLE puzivo.account_deletions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.account_exports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.account_deletions, puzivo.account_exports FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
