// PROTOTYPE, throwaway. Question: does a third rapid tap on Backspace feel
// right for clearing the draft, and where should the warning appear?
// A won. The bar now compares A with and without Roswitha's paw (P, Q).
// B, C and D lost but still open via ?variant=.
// ?zoom=live restores today's zoom behavior for comparison.
import { wipeAway } from "./paw.ts";
import "./triple-clear.css";

const variants = {
  A: "ohne Pfote",
  P: "Pfote, schnell",
  Q: "Pfote wie bei Ablehnung",
  B: "Ring lädt sich",
  C: "Wort verblasst",
  D: "× mit Zurückholen",
} as const;
type Variant = keyof typeof variants;

const ARMED_MS = 700; // How long the button stays armed after the second tap.
const UNDO_MS = 2500;
const OVERRUN_MS = 450; // Taps still in flight after a clear must not undo it.

const params = new URLSearchParams(location.search);
const keys = Object.keys(variants) as Variant[];
const shown: Variant[] = ["A", "P", "Q"];
const asked = params.get("variant")?.toUpperCase() as Variant;
const variant = keys.includes(asked) ? asked : "A";
const guarded = params.get("zoom") !== "live";
// B shows the time left, so it can afford a longer window between taps.
const RAPID_MS = Number(params.get("gap")) || (variant === "B" ? 600 : 350);

function go(changes: Record<string, string>) {
  for (const [key, value] of Object.entries(changes)) params.set(key, value);
  location.search = params.toString();
}

function guardZoom() {
  document.documentElement.classList.add("zoom-guard");
  let fingers = 0;
  document.addEventListener(
    "touchstart",
    (event) => {
      fingers = Math.max(fingers, event.touches.length);
    },
    { passive: true },
  );
  document.addEventListener(
    "touchend",
    (event) => {
      if (event.touches.length) return;
      const single = fingers === 1;
      fingers = 0;
      const target = event.target as Element;
      const control = target.closest("button, a, select, summary, dialog");
      // Backspace runs on pointer events, so it does not need its click.
      if (single && event.cancelable && (!control || control.id === "delete"))
        event.preventDefault();
    },
    { passive: false },
  );
}

export function setupTripleClear(
  remove: HTMLButtonElement,
  draft: HTMLElement,
  current: () => string,
  edit: (word: string) => void,
) {
  if (guarded) guardZoom();
  document.documentElement.dataset.variant = variant;

  remove.insertAdjacentHTML(
    "beforeend",
    `<svg class="clear" aria-hidden="true" viewBox="-40 -40 80 80">
      <circle r="32" fill="currentColor"/>
      <path d="M-10 -10L10 10M10 -10L-10 10" stroke="#fffef9" stroke-width="5" stroke-linecap="square"/>
    </svg>
    <svg class="undo" aria-hidden="true" viewBox="-40 -40 80 80">
      <path d="M-13 -5H5A8.5 8.5 0 0 1 5 12H-6M-6 -12L-13 -5L-6 2" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="square"/>
    </svg>
    <svg class="ring" aria-hidden="true" viewBox="-40 -40 80 80">
      <circle r="30" pathLength="3" transform="rotate(-90)" fill="none" stroke="currentColor" stroke-width="4"/>
    </svg>`,
  );
  const ring = remove.querySelector<SVGCircleElement>(".ring circle");

  const { readout, bar } = switcher();
  document.body.append(bar);

  let taps = 0;
  let last = Number.NEGATIVE_INFINITY;
  let gaps: number[] = [];
  let expiry: number | undefined;
  let undo: { word: string; since: number } | undefined;
  let own = false;
  let ghost: SVGSVGElement | undefined;

  function face(state: "" | "armed" | "undo") {
    remove.dataset.face = state;
    draft.classList.toggle("going", state === "armed" && variant === "C");
  }

  function reset() {
    window.clearTimeout(expiry);
    taps = 0;
    face("");
    if (undo) {
      undo = undefined;
      remove.disabled = !current();
    }
    drawRing(0);
  }

  function drawRing(from: number) {
    if (!ring) return;
    for (const animation of ring.getAnimations()) animation.cancel();
    ring.style.strokeDasharray = "0 9";
    if (from && variant === "B")
      ring.animate(
        [{ strokeDasharray: `${from} 9` }, { strokeDasharray: "0 9" }],
        { duration: RAPID_MS },
      );
  }

  function change(word: string) {
    own = true;
    edit(word);
    own = false;
  }

  function sweepAway() {
    const svg = draft.querySelector("svg");
    if (!svg || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, top, width, height } = svg.getBoundingClientRect();
    ghost?.remove();
    const wiped = svg.cloneNode(true) as SVGSVGElement;
    ghost = wiped;
    wiped.classList.add("ghost");
    Object.assign(wiped.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    document.body.append(wiped);
    if (variant === "P" || variant === "Q") {
      wipeAway(wiped, variant === "P" ? 1.8 : 1).onfinish = () =>
        wiped.remove();
      return;
    }
    const start = variant === "C" ? 0.35 : 1;
    wiped.animate(
      [
        { transform: "none", opacity: start },
        { transform: "translateX(-45%) scaleX(.3)", opacity: 0 },
      ],
      { duration: 170, easing: "ease-in" },
    ).onfinish = () => wiped.remove();
  }

  function clear() {
    const word = current();
    sweepAway();
    reset();
    change("");
    if (variant !== "D") return;
    undo = { word, since: performance.now() };
    remove.disabled = false;
    face("undo");
    expiry = window.setTimeout(reset, UNDO_MS);
  }

  function tap() {
    const now = performance.now();
    const gap = now - last;
    last = now;
    gaps = gap < 1500 ? [...gaps, Math.round(gap)].slice(-4) : [];
    const report = (what: string) => {
      readout.textContent = `${gaps.join(" · ") || "–"} ms → ${what}`;
    };

    if (undo) {
      if (now - undo.since < OVERRUN_MS) return report("übergangen");
      const { word } = undo;
      reset();
      change(word);
      return report("zurückgeholt");
    }
    const armed = taps >= 2;
    if (armed) {
      clear();
      return report("alles gelöscht");
    }
    window.clearTimeout(expiry);
    taps = gap < RAPID_MS ? taps + 1 : 1;
    change(current().slice(0, -1));
    if (!current()) {
      reset();
      return report("leer");
    }
    drawRing(taps);
    // With one letter left, clearing and deleting are the same.
    if (taps === 2 && current().length > 1) face("armed");
    expiry = window.setTimeout(
      reset,
      taps === 2 && variant !== "B" ? ARMED_MS : RAPID_MS,
    );
    report(taps === 2 ? "bereit" : "ein Buchstabe");
  }

  return {
    tap,
    undoable: () => Boolean(undo),
    /** Any other edit wins over a pending clear or undo. */
    edited() {
      if (own) return;
      ghost?.remove();
      reset();
    },
  };
}

function switcher() {
  const bar = document.createElement("div");
  bar.id = "prototype-bar";
  bar.innerHTML = `
    <button type="button" aria-label="Vorige Variante">‹</button>
    <div><b></b><small></small></div>
    <button type="button" aria-label="Nächste Variante">›</button>
    <button type="button" class="zoom"></button>`;
  const [previous, next, zoom] = bar.querySelectorAll("button");
  const step = (by: number) =>
    go({
      variant: shown[(shown.indexOf(variant) + by + shown.length) % shown.length],
    });
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  document.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  });
  zoom.onclick = () => go({ zoom: guarded ? "live" : "neu" });
  const showZoom = () => {
    const scale = window.visualViewport?.scale ?? 1;
    zoom.textContent = `Zoom ${guarded ? "neu" : "wie live"} ${scale.toFixed(2)}`;
    zoom.classList.toggle("zoomed", scale > 1.01);
  };
  showZoom();
  window.visualViewport?.addEventListener("resize", showZoom);
  const title = bar.querySelector("b");
  const readout = bar.querySelector("small");
  if (!title || !readout) throw new Error("Missing prototype bar");
  title.textContent = `${variant} · ${variants[variant]}`;
  readout.textContent = "Wort tippen, dann schnell löschen";
  return { bar, readout };
}
