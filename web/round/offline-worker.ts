/// <reference lib="webworker" />

export {};
declare const self: ServiceWorkerGlobalScope;
// The round build supplies the filenames, integrity values and cache name.
declare const files: Record<string, string>;
declare const cacheName: string;

async function prepare() {
  const cache = await caches.open(cacheName);
  const missing = [];
  for (const [path, integrity] of Object.entries(files)) {
    if (!(await cache.match(path)))
      missing.push(new Request(path, { integrity, cache: "reload" }));
  }
  if (missing.length) await cache.addAll(missing);
}

self.addEventListener("install", (event) => {
  event.waitUntil(prepare());
});

// The browser can evict files without unregistering this worker.
self.addEventListener("message", (event) => {
  const [reply] = event.ports;
  if (event.data !== "prepare" || !reply) return;
  event.waitUntil(
    prepare().then(
      () => reply.postMessage(true),
      () => reply.postMessage(false),
    ),
  );
});

const scope = new URL(self.registration.scope);
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(scope.href)) return;

  const url = new URL(request.url);
  let path = url.pathname.slice(scope.pathname.length);
  if (path === "" || path === "index.html") {
    if (!url.searchParams.has("daily")) return;
    path = "index.html";
  }
  if (!Object.hasOwn(files, path)) return;
  // Match by the install key. Vite varies responses by Origin, which can
  // differ between a preload and the same page’s script or stylesheet.
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(path))
      .then((cached) => cached ?? fetch(request)),
  );
});
