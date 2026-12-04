const scope = self.registration.scope;
const cachePrefix = `puzivo-static:${scope}:`;
const cacheName = `${cachePrefix}${BUILD_ID}`;
const manifest = new Set(BUILD_FILES.map((file) => new URL(file, scope).href));
const shell = new URL("index.html", scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        [...manifest].map((url) => new Request(url, { cache: "reload" })),
      );
    })(),
  );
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
  if (
    request.mode === "navigate" &&
    url.origin === self.location.origin &&
    (url.pathname === new URL(scope).pathname ||
      url.pathname === new URL(shell).pathname)
  ) {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(shell)) ?? Response.error();
      }),
    );
    return;
  }
  if (manifest.has(url.href)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(url.href)) ?? fetch(request);
      })(),
    );
  }
});
