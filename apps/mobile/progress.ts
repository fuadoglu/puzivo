import {
  createFirstPlaySession,
  type ProgressStore,
} from "@puzivo/first-play/session";
import {
  initializeStarterProgress,
  readStarterProgress,
  writeStarterProgress,
} from "@puzivo/first-play/sqlite";
import { openDatabaseAsync } from "expo-sqlite";

async function openProgress(): Promise<ProgressStore> {
  const db = await openDatabaseAsync("puzivo-local-progress.db");
  try {
    await db.execAsync(initializeStarterProgress);
  } catch (error) {
    await db.closeAsync();
    throw error;
  }

  return {
    async load() {
      const row = await db.getFirstAsync<{
        revision: number;
        snapshot: string;
      }>(readStarterProgress);
      if (!row) return null;
      const progress = JSON.parse(row.snapshot);
      if (progress?.revision !== row.revision)
        throw new Error("Inconsistent starter progress");
      return progress;
    },
    async write(expectedRevision, next) {
      const result = await db.runAsync(writeStarterProgress, {
        $expected: expectedRevision,
        $next: next.revision,
        $snapshot: JSON.stringify(next),
      });
      return result.changes === 1;
    },
  };
}

export const firstPlaySession = createFirstPlaySession(openProgress);
