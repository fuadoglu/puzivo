BEGIN;

CREATE SCHEMA puzivo;
REVOKE ALL ON SCHEMA puzivo FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE puzivo.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  player_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK (player_number > 0),
  nickname varchar(40) CHECK (nickname IS NULL OR length(btrim(nickname)) > 0),
  locale varchar(35) NOT NULL DEFAULT 'en' CHECK (length(locale) > 0),
  ranking_country varchar(2) CHECK (ranking_country ~ '^[A-Z]{2}$'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE FUNCTION puzivo.enforce_profile_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.player_number IS DISTINCT FROM OLD.player_number THEN
    RAISE EXCEPTION 'Player identity is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_identity_immutable
BEFORE UPDATE OF id, player_number ON puzivo.profiles
FOR EACH ROW
EXECUTE FUNCTION puzivo.enforce_profile_identity();

CREATE TABLE puzivo.installations (
  id uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES puzivo.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE INDEX installations_profile_id_idx ON puzivo.installations (profile_id);

ALTER TABLE puzivo.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzivo.installations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA puzivo FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA puzivo FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION puzivo.enforce_profile_identity() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
