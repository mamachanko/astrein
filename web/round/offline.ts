import { newVersionReady } from "./version.ts";

export async function prepareOffline(
  hint: HTMLElement,
  offerVersion: () => void,
) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  function show(available: boolean) {
    hint.textContent = available
      ? "Offline spielbar, solange dein Gerät die Spieldaten behält."
      : "Das Spiel konnte nicht offline gespeichert werden. Lade die Seite mit Internetverbindung neu.";
    hint.hidden = false;
  }

  try {
    const registration = await navigator.serviceWorker.register(
      "./offline-worker.js",
      { type: "module" },
    );
    const worker =
      registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) return show(false);
    const update = () => {
      if (worker.state === "redundant") return show(false);
      if (worker.state !== "activated") return;
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = async ({ data }) => {
        port1.close();
        if (data === true && (await newVersionReady())) offerVersion();
        show(data === true);
      };
      worker.postMessage("prepare", [port2]);
    };
    worker.addEventListener("statechange", update);
    window.addEventListener("online", update);
    window.addEventListener("focus", update);
    // Returning to an app on a phone does not always focus the window.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") update();
    });
    update();
  } catch {
    show(false);
  }
}
