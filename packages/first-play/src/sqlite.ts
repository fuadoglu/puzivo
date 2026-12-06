export const initializeStarterProgress = `
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = FULL;
  CREATE TABLE IF NOT EXISTS starter_progress (
    slot INTEGER PRIMARY KEY CHECK (slot = 1),
    revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
    snapshot TEXT NOT NULL
  );
`;

export const readStarterProgress =
  "SELECT revision, snapshot FROM starter_progress WHERE slot = 1";

export const writeStarterProgress = `
  INSERT INTO starter_progress(slot, revision, snapshot)
  SELECT 1, $next, $snapshot
  WHERE $expected = 0 OR EXISTS (
    SELECT 1 FROM starter_progress WHERE slot = 1 AND revision = $expected
  )
  ON CONFLICT(slot) DO UPDATE
  SET revision = excluded.revision, snapshot = excluded.snapshot
  WHERE starter_progress.revision = $expected
`;
