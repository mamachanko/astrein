import { targetScore } from "../../rules/round.ts";
import { easeInOut, easeOut } from "./easing.ts";

// The bar fills in mint as the flying points arrive, then the mint turns to ink.
const fill = { delay: 900, duration: 240 };
const settling = { delay: 1000, duration: 240 };

export function setupScore(label: HTMLElement, progress: HTMLProgressElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let total = 0;
  let frame = 0;

  function paint(points: number) {
    label.textContent = `${Math.round(points)} / ${targetScore}`;
    progress.value = points;
  }

  function settle() {
    cancelAnimationFrame(frame);
    paint(total);
    progress.style.removeProperty("--settled");
  }
  reduced.addEventListener("change", settle);

  function charge(next: number) {
    settle();
    const from = total;
    total = next;
    const start = performance.now();
    function move(now: number) {
      const elapsed = now - start;
      if (elapsed >= settling.delay + settling.duration) return settle();
      frame = requestAnimationFrame(move);
      if (elapsed <= fill.delay) return;
      const gained =
        (total - from) * easeOut((elapsed - fill.delay) / fill.duration);
      const settled =
        gained * easeInOut((elapsed - settling.delay) / settling.duration);
      paint(from + gained);
      const share =
        Math.min(from + settled, targetScore) /
        Math.min(from + gained, targetScore);
      progress.style.setProperty("--settled", `${share * 100}%`);
    }
    frame = requestAnimationFrame(move);
  }

  return {
    settle,
    charge,
    show(next: number) {
      total = next;
      settle();
    },
    tip(points: number) {
      const { x, y, width } = progress.getBoundingClientRect();
      return { x: x + width * Math.min(1, points / targetScore), y };
    },
  };
}
