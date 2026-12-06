const scope = self.registration.scope;
const cachePrefix = `puzivo-static:${scope}:`;
const cacheName = `${cachePrefix}${BUILD_ID}`;
const manifest = new Map(
  BUILD_FILES.map(([file, integrity]) => [
    new URL(file, scope).href,
    integrity,
  ]),
);
const shell = new URL("index.html", scope).href;
let fillingCache;

async function populateCache() {
  // A rollback can install the same release that still controls open tabs.
  const existingCache = await caches.has(cacheName);
  const cache = await caches.open(cacheName);
  try {
    await cache.addAll(
      [...manifest].map(
        ([url, integrity]) =>
          new Request(url, {
            cache: "reload",
            credentials: "omit",
            integrity,
            mode: "same-origin",
            redirect: "error",
          }),
      ),
    );
  } catch (error) {
    if (!existingCache) await caches.delete(cacheName);
    throw error;
  }
  return cache;
}

function fillCache() {
  fillingCache ??= populateCache().finally(() => {
    fillingCache = undefined;
  });
  return fillingCache;
}

self.addEventListener("install", (event) => {
  event.waitUntil(fillCache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isShell =
    request.mode === "navigate" &&
    url.origin === self.location.origin &&
    (url.pathname === new URL(scope).pathname ||
      url.pathname === new URL(shell).pathname);
  if (isShell || manifest.has(url.href)) {
    event.respondWith(
      (async () => {
        const key = isShell ? shell : url.href;
        const cached = await caches.match(key, { cacheName });
        if (cached) return cached;
        try {
          const restored = await (await fillCache()).match(key);
          if (restored) return restored;
        } catch {
          // The delivered app can still run when an evicted release cannot be restored.
        }
        return fetch(request);
      })(),
    );
  }
});
