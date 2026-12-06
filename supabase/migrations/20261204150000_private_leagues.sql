BEGIN;

CREATE TABLE puzivo.leagues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE RESTRICT,
  owner_role text GENERATED ALWAYS AS ('owner'::text) STORED,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60 AND name = btrim(name)
    AND name ~ '[^[:space:]]' AND name !~ '[[:cntrl:]]' AND name !~ U&'[\202A-\202E\2066-\2069]'),
  cadence text NOT NULL CHECK (cadence IN ('weekly', 'monthly')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX leagues_owner_idx ON puzivo.leagues (owner_id);

CREATE TABLE puzivo.league_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES puzivo.leagues(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'left', 'removed')),
  CHECK (state = 'active' OR role = 'member'),
  UNIQUE (league_id, player_id),
  UNIQUE (league_id, player_id, role)
);
CREATE UNIQUE INDEX league_single_owner ON puzivo.league_members (league_id) WHERE role = 'owner';
CREATE INDEX league_members_player_idx ON puzivo.league_members (player_id, league_id);
CREATE INDEX league_members_page_idx ON puzivo.league_members (league_id, id) WHERE state = 'active';
ALTER TABLE puzivo.leagues ADD CONSTRAINT league_owner_is_member
  FOREIGN KEY (id, owner_id, owner_role) REFERENCES puzivo.league_members (league_id, player_id, role)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE puzivo.league_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES puzivo.leagues(id) ON DELETE CASCADE,
  issued_by uuid REFERENCES puzivo.profiles(id) ON DELETE SET NULL,
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  expires_at timestamptz NOT NULL,
  max_uses integer NOT NULL CHECK (max_uses BETWEEN 1 AND 10000),
  uses integer NOT NULL DEFAULT 0 CHECK (uses BETWEEN 0 AND max_uses),
  revoked_at timestamptz,
  UNIQUE (league_id, id)
);
CREATE INDEX league_invites_issuer_idx ON puzivo.league_invites (issued_by);
CREATE INDEX league_invites_live_idx ON puzivo.league_invites (league_id, issued_by) WHERE revoked_at IS NULL;

CREATE TABLE puzivo.league_invite_admissions (
  league_id uuid NOT NULL,
  invite_id uuid NOT NULL,
  player_id uuid NOT NULL,
  PRIMARY KEY (invite_id, player_id),
  FOREIGN KEY (league_id, invite_id) REFERENCES puzivo.league_invites(league_id, id) ON DELETE CASCADE,
  FOREIGN KEY (league_id, player_id) REFERENCES puzivo.league_members(league_id, player_id) ON DELETE CASCADE
);
CREATE INDEX league_invite_admissions_member_idx ON puzivo.league_invite_admissions (league_id, player_id);

CREATE TABLE puzivo.league_requests (
  actor_id uuid REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  action text,
  key_hash bytea CHECK (octet_length(key_hash) = 32),
  payload_hash bytea NOT NULL CHECK (octet_length(payload_hash) = 32),
  league_id uuid NOT NULL REFERENCES puzivo.leagues(id) ON DELETE CASCADE,
  PRIMARY KEY (actor_id, action, key_hash)
);
CREATE INDEX league_requests_league_idx ON puzivo.league_requests (league_id);

CREATE TABLE puzivo.league_write_limits (
  actor_id uuid PRIMARY KEY REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 60)
);

ALTER TABLE puzivo.leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_invite_admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.league_write_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON puzivo.leagues, puzivo.league_members, puzivo.league_invites,
  puzivo.league_invite_admissions, puzivo.league_requests, puzivo.league_write_limits
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
