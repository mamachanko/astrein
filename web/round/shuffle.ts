const duration = 200;
const pairSwap = [1, -1];
const arcs = [pairSwap, [1, -3], [3, -1], [2, -2]];

function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// Clockwise from twelve o'clock on the reference's 324 × 344 board.
function position(slot: number, lane = 0) {
  const angle = (slot * Math.PI) / 3;
  const radius = 116 + lane * (lane > 0 ? 35 : 28);
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

export function setupShuffle(
  button: HTMLButtonElement,
  outer: HTMLButtonElement[],
  order = [0, 2, 4, 5, 3, 1],
  onChange?: (order: number[]) => void,
) {
  const ring = order.map((i) => outer[i]);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame: number | undefined;
  let queued = false;

  for (const tile of ring) {
    tile.onpointerdown = (event) => {
      if (frame === undefined) return;
      tile.setPointerCapture(event.pointerId);
      if (event.pointerType !== "touch") return;
      // The browser can send its synthetic click to a different tile at release.
      tile.ontouchend = (touch) => {
        tile.ontouchend = null;
        touch.preventDefault();
        tile.click();
      };
    };
    tile.onpointercancel = () => {
      tile.ontouchend = null;
    };
  }

  function settle() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    for (const [slot, tile] of ring.entries()) {
      const { x, y } = position(slot);
      tile.style.left = `${50 + (100 * x) / 324}%`;
      tile.style.top = `${50 + (100 * y) / 344}%`;
      tile.style.transform = "";
    }
    frame = undefined;
  }
  settle();

  function shuffle() {
    if (frame !== undefined) {
      if (!reducedMotion.matches) {
        queued = true;
        return;
      }
      stop();
    }

    const pairs = Math.random() < 0.5;
    const steps = pairs
      ? pairSwap
      : arcs[Math.floor(Math.random() * arcs.length)];
    const direction = Math.random() < 0.5 ? 1 : -1;
    const moves = ring.map((tile, from) => {
      const jump = steps[from % 2] * direction;
      const to = (from + jump + ring.length) % ring.length;
      const pair = (from % 2 ? to : from) / 2;
      return {
        tile,
        from,
        to,
        jump,
        origin: position(from),
        delay: pairs ? pair * 0.16 : 0,
      };
    });
    for (const { tile, to } of moves) ring[to] = tile;
    onChange?.(ring.map((tile) => outer.indexOf(tile)));
    if (reducedMotion.matches) return settle();

    const start = performance.now();
    function move(now: number) {
      const elapsed = (now - start) / duration;
      if (elapsed >= 1 || reducedMotion.matches) {
        settle();
        if (queued) {
          queued = false;
          shuffle();
        }
        return;
      }

      for (const { tile, from, jump, origin, delay } of moves) {
        const t = (elapsed - delay) / (pairs ? 0.68 : 1);
        const lane = Math.sign(jump) * ease(Math.min(t, 1 - t) / 0.28);
        const progress = ease((t - 0.13) / 0.74);
        const { x, y } = position(from + jump * progress, lane);
        // Translations are relative to the 116 × 112 tile.
        const dx = (100 * (x - origin.x)) / 116 - 50;
        const dy = (100 * (y - origin.y)) / 112 - 50;
        const scale = 1 - Math.abs(lane) * (lane > 0 ? 0.46 : 0.51);
        tile.style.transform = `translate(${dx}%, ${dy}%) scale(${scale})`;
      }
      frame = requestAnimationFrame(move);
    }
    frame = requestAnimationFrame(move);
  }

  function stop() {
    queued = false;
    settle();
  }

  let release: number | undefined;
  function press() {
    window.clearTimeout(release);
    button.classList.add("pressed");
    release = window.setTimeout(() => button.classList.remove("pressed"), 65);
  }
  button.onpointerdown = press;
  button.onclick = (event) => {
    if (!event.detail) press();
    shuffle();
  };
  return stop;
}
