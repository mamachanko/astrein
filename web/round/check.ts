import { minimumWordLength } from "../../rules/round.ts";
import type { DraftSource } from "./draft.ts";
import { element } from "./view.ts";

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function easeOut(value: number) {
  return 1 - (1 - clamp(value)) ** 3;
}

export function setupCheck(button: HTMLButtonElement) {
  const rim = element<SVGGElement>(".rim", button);
  const charge = rim.querySelectorAll<SVGUseElement>(".charge use");
  const face = element<SVGCircleElement>(".face", button);
  const pool = element<SVGCircleElement>(".pool", button);
  const solid = element<SVGCircleElement>(".solid", button);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let target = 0;
  let filled = 0;
  let merge = 0;
  let frame = 0;

  function paint() {
    for (const [index, quarter] of charge.entries()) {
      const fraction = clamp(filled - index);
      quarter.style.opacity = String(Math.min(1, fraction * 7));
      quarter.style.strokeDasharray = fraction < 1 ? `${fraction} 2` : "none";
    }

    // Close the gaps, then thicken the ring inward at a fixed outer radius.
    const phase = (from: number, to: number) =>
      clamp((merge - from) / (to - from));
    const width = 32 - 28.2 * (1 - phase(0.37, 0.98)) ** 2.1;
    const disk = phase(0.9, 0.98);
    rim.style.opacity = String(1 - phase(0.37, 0.47));
    pool.r.baseVal.value = 32 - width / 2;
    pool.style.strokeWidth = String(width);
    pool.style.opacity = String(easeOut(phase(0.25, 0.42)) * (1 - disk));
    face.style.opacity = String(1 - disk);
    solid.style.opacity = String(disk);
  }

  function settle() {
    cancelAnimationFrame(frame);
    filled = target;
    merge = target === minimumWordLength ? 1 : 0;
    paint();
  }
  reduced.addEventListener("change", settle);

  return function drawCheck(length: number, source: DraftSource) {
    button.disabled = length < minimumWordLength;
    const next = Math.min(length, minimumWordLength);
    if (next === target) return;
    target = next;
    if (source === "restore" || reduced.matches || !length) return settle();

    cancelAnimationFrame(frame);
    const start = performance.now();
    const from = filled;
    const fromMerge = merge;
    const ready = target === minimumWordLength;
    function move(now: number) {
      const t = clamp((now - start) / (ready ? 255 : 125));
      filled = from + (target - from) * easeOut(ready ? t / 0.34 : t);
      merge = ready
        ? fromMerge + (1 - fromMerge) * t
        : fromMerge * (1 - easeOut(t));
      paint();
      if (t < 1) frame = requestAnimationFrame(move);
    }
    frame = requestAnimationFrame(move);
  };
}
