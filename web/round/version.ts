const key = "astrein.refreshed";

function takeRefreshed() {
  try {
    const refreshed = sessionStorage.getItem(key) !== null;
    sessionStorage.removeItem(key);
    return refreshed;
  } catch {
    // Without a marker a silent refresh could loop.
    return true;
  }
}

export const refreshed = takeRefreshed();

function revision(page: ParentNode) {
  return page.querySelector<HTMLMetaElement>('meta[name="revision"]')?.content;
}

export async function newVersionReady() {
  try {
    // The worker answers with the page from its latest complete download.
    const response = await fetch("./index.html", { cache: "no-cache" });
    if (!response.ok) return false;
    const page = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    const next = revision(page);
    return next !== undefined && next !== revision(document);
  } catch {
    return false;
  }
}

export async function refreshOnOpening() {
  // Refresh at most once per opening, whatever the server answers next.
  if (refreshed || !navigator.serviceWorker?.controller) return false;
  if (!(await newVersionReady())) return false;
  try {
    sessionStorage.setItem(key, "");
  } catch {
    return false;
  }
  location.reload();
  return true;
}
