/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

const cacheName =
  import.meta.env.MODE === "round" ? "astrein-rehearsal-v1" : "astrein-game-v2";
const manifest = "offline.json";
const game = "game.json";
type Files = Record<string, string>;

async function checkManifest(
  files: Files,
  cache: Cache,
  known: Files,
  signal: AbortSignal,
) {
  if (
    !files["index.html"] ||
    !files["offline-worker.js"] ||
    (import.meta.env.MODE !== "round" && !files[game]) ||
    !Object.values(files).every((digest) =>
      /^sha256-[A-Za-z0-9+/]{43}=$/.test(digest),
    )
  )
    throw new Error("Incomplete game manifest");

  // The page lists every chunk, including lazy imports. A manifest missing
  // even one chunk cannot replace a working offline game.
  const integrity = files["index.html"];
  const cached =
    integrity === known["index.html"] && (await cache.match("index.html"));
  const index =
    cached ||
    (await fetch("index.html", {
      integrity,
      cache: "reload",
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    }));
  const assets = Object.keys(files)
    .filter((path) => path.startsWith("assets/"))
    .sort();
  if (
    !index.ok ||
    !assets.length ||
    !(await index.text()).includes(
      `<meta name="offline-assets" content="${assets.join(" ")}">`,
    )
  )
    throw new Error("Incomplete game assets");
}

async function prepare(restarted: AbortSignal) {
  const cache = await caches.open(cacheName);
  const known: Files = (await (await cache.match(manifest))?.json()) ?? {};
  const present = new Set((await cache.keys()).map((request) => request.url));
  const has = (path: string) =>
    present.has(new URL(path, self.registration.scope).href);
  try {
    const response = await fetch(manifest, {
      cache: "no-store",
      signal: AbortSignal.any([restarted, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) throw new Error("Missing game manifest");
    const files: Files = await response.clone().json();
    await checkManifest(files, cache, known, restarted);
    const signal = AbortSignal.any([restarted, AbortSignal.timeout(30000)]);
    const needed: Request[] = [];
    for (const [path, integrity] of Object.entries(files))
      if (known[path] !== integrity || !has(path))
        needed.push(new Request(path, { integrity, cache: "reload", signal }));

    // addAll commits these files together. A failed transfer cannot change
    // either the installed page or the puzzles for the next draw.
    if (needed.length) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        await response.arrayBuffer(),
      );
      const integrity = `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
      needed.push(
        new Request(manifest, { integrity, cache: "reload", signal }),
      );
      await cache.addAll(needed);
    }
  } catch (error) {
    if (!known["index.html"] || !Object.keys(known).every(has)) throw error;
    await checkManifest(known, cache, known, AbortSignal.timeout(3000));
  }
}

let latest = Promise.resolve();
let queued = false;
let running = new AbortController();
function update() {
  // A reconnect can arrive while the offline request is still failing.
  // Share a queued check, but never one that has already started.
  if (queued) return latest;
  queued = true;
  function run() {
    queued = false;
    running = new AbortController();
    return prepare(running.signal);
  }
  latest = latest.then(run, run);
  return latest;
}

self.addEventListener("install", (event) => {
  event.waitUntil(update());
});

self.addEventListener("message", (event) => {
  const [reply] = event.ports;
  if (event.data !== "prepare" || !reply) return;
  event.waitUntil(
    update().then(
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
    if (import.meta.env.MODE === "round" && !url.searchParams.has("daily"))
      return;
    path = "index.html";
  }
  // Opening the game replaces a download that may have stalled. It waits
  // briefly for the new one, which otherwise finishes while the player starts.
  let updated: Promise<void> | undefined;
  if (path === game && !url.searchParams.has("ready")) {
    running.abort();
    updated = update();
    event.waitUntil(updated.catch(() => {}));
  }
  async function serve() {
    const cache = await caches.open(cacheName);
    if (updated)
      await ((await cache.match(game))
        ? Promise.race([
            updated,
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ])
        : updated);
    return (await cache.match(path)) ?? fetch(request);
  }
  event.respondWith(serve());
});
