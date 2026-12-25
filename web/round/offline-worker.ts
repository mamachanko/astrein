/// <reference lib="webworker" />

import { isEditionNumber } from "../../rules/edition.ts";
import { isPuzzleDate } from "../../rules/daily.ts";
declare const self: ServiceWorkerGlobalScope;

const cacheName =
  import.meta.env.MODE === "round" ? "astrein-rehearsal-v1" : "astrein-game-v1";
const manifest = "offline.json";
const activation = "activation.json";
type Files = Record<string, string>;

async function checkManifest(files: Files, cache: Cache, known: Files) {
  if (
    !files["index.html"] ||
    !Object.values(files).every((digest) =>
      /^sha256-[A-Za-z0-9+/]{43}=$/.test(digest),
    )
  )
    throw new Error("Incomplete game manifest");
  if (import.meta.env.MODE === "round") return;
  const integrity = files[activation];
  if (!integrity) throw new Error("Missing activation digest");
  const cached =
    integrity === known[activation] && (await cache.match(activation));
  const response =
    cached ||
    (await fetch(activation, {
      cache: "reload",
      integrity,
      signal: AbortSignal.timeout(3000),
    }));
  const { active, pending } = await response.json();
  const included = (edition: number) =>
    isEditionNumber(edition) && files[`editions/${edition}.json`];
  if (
    !response.ok ||
    !included(active) ||
    (pending !== undefined &&
      (!included(pending?.edition) || !isPuzzleDate(pending.from)))
  )
    throw new Error("Incomplete activation plan");
}

async function prepare() {
  const cache = await caches.open(cacheName);
  const known: Files = (await (await cache.match(manifest))?.json()) ?? {};
  const present = new Set((await cache.keys()).map((request) => request.url));
  const has = (path: string) =>
    present.has(new URL(path, self.registration.scope).href);
  try {
    const response = await fetch(manifest, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Missing game manifest");
    const files: Files = await response.clone().json();
    await checkManifest(files, cache, known);
    const needed: Request[] = [];
    for (const [path, integrity] of Object.entries(files))
      if (known[path] !== integrity || !has(path))
        needed.push(new Request(path, { integrity, cache: "reload" }));

    // addAll commits these files together. A failed transfer cannot change
    // either the installed page or the available editions.
    if (needed.length) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        await response.arrayBuffer(),
      );
      const integrity = `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
      needed.push(new Request(manifest, { integrity, cache: "reload" }));
      await cache.addAll(needed);
    }
  } catch (error) {
    if (!known["index.html"] || !Object.keys(known).every(has)) throw error;
    await checkManifest(known, cache, known);
  }
}

let latest = Promise.resolve();
let queued = false;
function update() {
  // A reconnect can arrive while the offline request is still failing.
  // Share a queued check, but never one that has already started.
  if (queued) return latest;
  queued = true;
  function run() {
    queued = false;
    return prepare();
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
  async function serve() {
    // The first draw pins today's edition. Refresh before that draw, including
    // on retry if a previous plan pointed at an evicted edition.
    if (path === activation) await update();
    const cache = await caches.open(cacheName);
    return (await cache.match(path)) ?? fetch(request);
  }
  event.respondWith(serve());
});
