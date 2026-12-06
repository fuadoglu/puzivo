import {
  createFirstPlaySession,
  type ProgressStore,
} from "@puzivo/first-play/session";

const databaseName = "puzivo-local-progress";
const storeName = "boards";
const starterKey = "tipsoo-lake";
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Progress database is busy"));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      db.onclose = () => {
        database = undefined;
      };
      resolve(db);
    };
  });
}

export async function openProgress(key: string): Promise<ProgressStore> {
  database ??= openDatabase().catch((error) => {
    database = undefined;
    throw error;
  });
  const db = await database;
  return {
    load() {
      return new Promise((resolve, reject) => {
        const request = db
          .transaction(storeName)
          .objectStore(storeName)
          .get(key);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result ?? null);
      });
    },
    write(expectedRevision, next) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite", {
          durability: "strict",
        });
        const boards = tx.objectStore(storeName);
        const saved = boards.get(key);
        let matches = false;
        saved.onsuccess = () => {
          const revision =
            saved.result === undefined ? 0 : saved.result?.revision;
          matches = revision === expectedRevision;
          if (matches) boards.put(next, key);
        };
        tx.oncomplete = () => resolve(matches);
        tx.onabort = () =>
          reject(tx.error ?? new Error("Progress transaction was interrupted"));
      });
    },
  };
}

export const firstPlaySession = createFirstPlaySession(() =>
  openProgress(starterKey),
);
