import { drawWord } from "./lettering.ts";

export type DraftSource = "input" | "restore";

const minimumRise = 0.14;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

export function canAnimateDraft(draft: HTMLElement) {
  return (
    !reduced.matches &&
    typeof SVGElement.prototype.animate === "function" &&
    typeof draft.getAnimations === "function"
  );
}

function highArc(index: number, length: number) {
  const scale = Math.min(36 / 37, 316 / (length * 32 + 12));
  const halfWidth = 16 * length * scale;
  const relativeX = ((index + 0.5) * 2) / length - 1;
  const lift = Math.max(0, halfWidth * minimumRise - 14 * scale);
  const x = relativeX * halfWidth;
  const curve = relativeX * relativeX;
  const y = (14 * curve - 5) * scale + lift * (curve - 0.5);
  const angle =
    13 +
    ((Math.atan(2 * minimumRise) * 180) / Math.PI - 13) *
      Math.min(1, lift / (5 * scale));
  return `translate(${x} ${y}) rotate(${angle * relativeX}) scale(${scale}) translate(-15.5 -19.5)`;
}

export function setupDraft(draft: HTMLElement, center: string) {
  function settle() {
    for (const animation of draft.getAnimations?.({ subtree: true }) ?? [])
      animation.cancel();
  }
  reduced.addEventListener("change", () => {
    if (reduced.matches) settle();
  });

  return function drawDraft(word: string, source: DraftSource) {
    if (!word || draft.querySelector(".reaction")) {
      settle();
      draft.replaceChildren();
      if (!word) return;
    }
    const move = source === "input" && canAnimateDraft(draft);
    const previous = move
      ? Array.from(draft.querySelectorAll("path"), (path) => path.getCTM())
      : [];

    const svg = drawWord(word, highArc, center);
    const text = document.createElement("span");
    text.className = "draft-text";
    text.textContent = word;
    draft.replaceChildren(text, svg);
    // Center the rotated ink, leaving room for square caps at both ends.
    const { x, y, width, height } = svg.getBBox();
    const frameHeight = Math.max(54, height + 16);
    text.style.setProperty("--aspect", String((width + 8) / frameHeight));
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
      // WebKit can resolve an implicit end frame to the identity transform.
      const local = path.transform.baseVal.consolidate();
      if (!local) continue;
      const transform = DOMMatrix.fromMatrix(local.matrix).toString();
      const start = position
        ? { transform: fromViewport.multiply(position).toString() }
        : { transform: `translateY(4px) ${transform}`, opacity: 0.24 };
      path.animate([start, { transform, opacity: 1 }], {
        duration: 145,
        easing: "ease-out",
      });
    }
  };
}
