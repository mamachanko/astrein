import { glyphs } from "./lettering.ts";

function highArc(index: number, length: number) {
  const scale = Math.min(36 / 37, 316 / (length * 32 + 12));
  const halfWidth = 16 * length * scale;
  const a = ((index + 0.5) * 2) / length - 1;
  // As the glyphs shrink, keep the rise at least 14% of the half-width.
  const lift = Math.max(0, halfWidth * 0.14 - 14 * scale);
  const x = a * halfWidth;
  const y = (14 * a * a - 5) * scale + lift * (a * a - 0.5);
  const angle =
    13 +
    ((Math.atan(0.28) * 180) / Math.PI - 13) * Math.min(1, lift / (5 * scale));
  return `translate(${x} ${y}) rotate(${angle * a}) scale(${scale}) translate(-15.5 -19.5)`;
}

export function setupDraft(draft: HTMLElement, center: string) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  reduced.addEventListener("change", () => {
    if (reduced.matches)
      for (const animation of draft.getAnimations({ subtree: true }))
        animation.cancel();
  });

  return function drawDraft(word: string, source: "input" | "restore") {
    if (!word) return draft.replaceChildren();
    const move = source === "input" && !reduced.matches;
    const previous = move
      ? Array.from(draft.querySelectorAll("path"), (path) => path.getCTM())
      : [];

    const spelling = document.createElement("span");
    spelling.className = "spoken";
    spelling.textContent = word;
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("aria-hidden", "true");
    for (const [index, letter] of [...word].entries()) {
      const path = document.createElementNS(namespace, "path");
      path.setAttribute("d", glyphs[letter]);
      path.setAttribute("transform", highArc(index, word.length));
      if (letter === center) path.classList.add("accent");
      svg.append(path);
    }
    draft.replaceChildren(spelling, svg);
    // Center the rotated ink, leaving room for square caps at both ends.
    const { x, y, width, height } = svg.getBBox();
    const frameHeight = Math.max(54, height + 16);
    svg.setAttribute(
      "viewBox",
      `${x - 4} ${y + (height - frameHeight) / 2} ${width + 8} ${frameHeight}`,
    );

    if (!move) return;
    // The viewBox changes on every edit. Start in the previous screen positions,
    // including any movement that was still in progress when the player tapped.
    const viewport = svg.getCTM();
    if (!viewport) return;
    const fromViewport = DOMMatrix.fromMatrix(viewport).inverse();
    for (const [index, path] of [...svg.querySelectorAll("path")].entries()) {
      const position = previous[index];
      const start = position
        ? { transform: fromViewport.multiply(position).toString() }
        : {
            transform: `translateY(4px) ${getComputedStyle(path).transform}`,
            opacity: 0.24,
          };
      path.animate([start, {}], { duration: 145, easing: "ease-out" });
    }
  };
}
