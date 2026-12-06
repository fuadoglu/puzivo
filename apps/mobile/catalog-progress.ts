export const activeCatalogKey = "puzivo-active-catalog";

type CatalogStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function createCatalogProgress(storage: CatalogStorage) {
  let restoreAllowed = true;
  let initialMarker: Promise<string | null | undefined> | undefined;
  let pendingWrite = Promise.resolve();
  let resumeUnavailable = false;
  const listeners = new Set<() => void>();

  function setResumeUnavailable(value: boolean) {
    if (value === resumeUnavailable) return;
    resumeUnavailable = value;
    for (const listener of listeners) listener();
  }

  function skipRestore() {
    restoreAllowed = false;
  }

  async function readMarker() {
    try {
      return await storage.getItem(activeCatalogKey);
    } catch {
      return undefined;
    }
  }

  function restoreOnce(onRestore: (key: string) => void) {
    let active = true;
    if (restoreAllowed) {
      initialMarker ??= readMarker();
      void initialMarker.then((key) => {
        if (!active || !restoreAllowed) return;
        skipRestore();
        setResumeUnavailable(key === undefined);
        if (key) onRestore(key);
      });
    }
    return () => {
      active = false;
    };
  }

  function remember(key: string | null) {
    skipRestore();
    // Serialize changes even when a screen unmounts during a pending update.
    pendingWrite = pendingWrite.then(async () => {
      try {
        if (key === null) await storage.removeItem(activeCatalogKey);
        else await storage.setItem(activeCatalogKey, key);
      } catch {
        setResumeUnavailable(true);
        return;
      }
      setResumeUnavailable(false);
    });
    return pendingWrite;
  }

  return {
    restoreOnce,
    skipRestore,
    remember,
    getSnapshot: () => resumeUnavailable,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
