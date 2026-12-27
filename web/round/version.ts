const key = "astrein.refreshed";

function takeRefreshed() {
  try {
    const refreshed = sessionStorage.getItem(key) !== null;
    sessionStorage.removeItem(key);
    return refreshed;
  } catch {
    return false;
  }
}

// Set for a page that opens a version it has just downloaded.
export const refreshed = takeRefreshed();

function rememberRefresh() {
  try {
    sessionStorage.setItem(key, "");
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function reload() {
  rememberRefresh();
  location.reload();
}

function revision(page: ParentNode) {
  return page.querySelector<HTMLMetaElement>('meta[name="revision"]')?.content;
}

export async function newVersion() {
  try {
    // On a first visit the worker does not answer requests from the page yet.
    // The server could name a version that is not completely downloaded.
    const response = await caches.match("./index.html", {
      cacheName: import.meta.env.CACHE,
    });
    if (!response) return;
    const page = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    const next = revision(page);
    if (next !== revision(document)) return next;
  } catch {
    // Without storage there is no other version to offer.
  }
}

export async function refreshOnOpening() {
  // Refresh at most once per opening, whatever the server answers next.
  if (refreshed || !navigator.serviceWorker?.controller) return false;
  // Without a marker a silent refresh could loop.
  if (!(await newVersion()) || !rememberRefresh()) return false;
  location.reload();
  return true;
}
