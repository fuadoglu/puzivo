import {
  createFirstPlaySession,
  type ProgressStore,
} from "@puzivo/first-play/session";
import {
  initializeCatalogProgress,
  initializeStarterProgress,
  readCatalogProgress,
  readStarterProgress,
  writeCatalogProgress,
  writeStarterProgress,
} from "@puzivo/first-play/sqlite";
import { openDatabaseAsync } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { createCatalogProgress } from "./catalog-progress";

let database: ReturnType<typeof openDatabaseAsync> | undefined;

async function initialize() {
  const db = await openDatabaseAsync("puzivo-local-progress.db");
  try {
    await db.execAsync(initializeStarterProgress + initializeCatalogProgress);
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
  return db;
}

export async function openProgress(key?: string): Promise<ProgressStore> {
  database ??= initialize().catch((error) => {
    database = undefined;
    throw error;
  });
  const db = await database;
  const params = key ? { $puzzle: key } : {};

  return {
    async load() {
      const row = await db.getFirstAsync<{
        revision: number;
        snapshot: string;
      }>(key ? readCatalogProgress : readStarterProgress, params);
      if (!row) return null;
      const progress = JSON.parse(row.snapshot);
      if (progress?.revision !== row.revision)
        throw new Error("Inconsistent local puzzle progress");
      return progress;
    },
    async write(expectedRevision, next) {
      const result = await db.runAsync(
        key ? writeCatalogProgress : writeStarterProgress,
        {
          ...params,
          $expected: expectedRevision,
          $next: next.revision,
          $snapshot: JSON.stringify(next),
        },
      );
      return result.changes === 1;
    },
  };
}

export const firstPlaySession = createFirstPlaySession(openProgress);
export const catalogProgress = createCatalogProgress(Storage);
