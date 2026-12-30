import { canAnimateDraft } from "./draft.ts";
import { showFeedback } from "./lettering.ts";
import { element } from "./view.ts";

const namespace = "http://www.w3.org/2000/svg";

const highlight = {
  sweep: { delay: 15, duration: 295 },
  paw: { delay: 0, duration: 413 },
  dismiss: 1400,
};
const points = {
  appear: { delay: 240, duration: 140 },
  fly: { delay: 600, duration: 320 },
  fade: { delay: 837, duration: 83 },
};
const erasure = {
  shake: 355,
  sweep: { delay: 1030, duration: 390 },
  paw: { delay: 955, duration: 565 },
  noticeFade: { delay: 1410, duration: 140 },
};
const pawFade = { enter: 65, exit: 95 };
const smooth = "cubic-bezier(.333,0,.667,1)";

function highlightBand(radius: number) {
  const band = document.createElementNS(namespace, "g");
  band.setAttribute("transform", "skewX(-12)");
  band.setAttribute("stroke-linecap", "butt");
  for (const [y, width, color] of [
    [7, 33, "#a4dec7"],
    [-7, 4, "#c0ead8"],
  ] as const) {
    const line = document.createElementNS(namespace, "path");
    line.setAttribute("d", `M${-radius} ${y} Q0 ${y - 19} ${radius} ${y}`);
    line.setAttribute("stroke", color);
    line.setAttribute("stroke-width", String(width));
    band.append(line);
  }
  return band;
}

function eraserDust(
  svg: SVGSVGElement,
  radius: number,
  sweep: KeyframeAnimationOptions,
) {
  for (let i = 0; i < 5; i++) {
    const fleck = document.createElementNS(namespace, "path");
    fleck.setAttribute("d", `M0 0h${2 + (i % 3) * 2}`);
    fleck.setAttribute("stroke", i % 3 ? "var(--ink)" : "var(--red)");
    fleck.setAttribute("stroke-width", "2.5");
    fleck.setAttribute("stroke-linecap", "round");
    fleck.setAttribute("opacity", "0");
    svg.append(fleck);
    const x = 10 + i * 5 - radius;
    const y = Math.sin(i * 12.23) * 28;
    fleck.animate(
      [
        {
          transform: `translate(${radius}px, 0) rotate(${i * 43}deg)`,
          opacity: 0,
        },
        { opacity: 1 },
        {
          transform: `translate(${x}px, ${y}px) rotate(${i * 43 + 65}deg)`,
          opacity: 0,
        },
      ],
      sweep,
    );
  }
}

type Point = { x: number; y: number };

type Reaction =
  | { kind: "answer"; points: number; destination: Point }
  | { kind: "unknown"; reason: string };

export function showReaction(
  draft: HTMLElement,
  svg: SVGSVGElement,
  result: Reaction,
) {
  svg.classList.add("reaction");
  const label = document.createElement("div");
  label.ariaHidden = "true";
  const accepted = result.kind === "answer";
  if (accepted) label.textContent = `+${result.points}`;
  else showFeedback(label, result.reason);
  draft.replaceChildren(svg, label);
  const radius = svg.getBBox().width / 2 + 11;
  const layer = accepted
    ? highlightBand(radius)
    : document.createElementNS(namespace, "g");
  if (!accepted) layer.append(...svg.children);
  svg.prepend(layer);
  if (canAnimateDraft(draft))
    animateReaction({ svg, layer, label, radius, result });
  return accepted
    ? highlight.dismiss
    : erasure.noticeFade.delay + erasure.noticeFade.duration;
}

/** PROTOTYPE: the rejection wipe without its shake, pause and notice. */
export function wipeAway(svg: SVGSVGElement, speed: number) {
  const radius = svg.getBBox().width / 2 + 11;
  const layer = document.createElementNS(namespace, "g");
  layer.append(...svg.children);
  const template = element<HTMLTemplateElement>("#paw");
  const paw = document.importNode(
    element<SVGGElement>("g", template.content),
    true,
  );
  svg.append(layer, paw);
  const lead = (erasure.sweep.delay - erasure.paw.delay) / speed;
  const sweep = {
    delay: lead,
    duration: erasure.sweep.duration / speed,
    easing: smooth,
    fill: "both",
  } satisfies KeyframeAnimationOptions;
  layer.animate(
    ["-9px", "calc(100% + 13px)"].map((right) => ({
      clipPath: `inset(-50px ${right} -50px -20px) fill-box`,
    })),
    sweep,
  );
  paw.animate(
    Array.from({ length: 17 }, (_, i) => {
      const x = 1 - i / 8;
      return {
        transform: `translate(${x * radius}px, ${14 * x * x - 4}px) rotate(-45deg) scale(1.07)`,
      };
    }),
    sweep,
  );
  eraserDust(svg, radius, sweep);
  const duration = erasure.paw.duration / speed;
  return paw.animate(
    [
      { opacity: 0 },
      { opacity: 1, offset: pawFade.enter / erasure.paw.duration },
      { opacity: 1, offset: 1 - pawFade.exit / erasure.paw.duration },
      { opacity: 0 },
    ],
    duration,
  );
}

function flyPoints(label: HTMLElement, destination: Point) {
  const { x, y, width, height } = label.getBoundingClientRect();
  const dx = destination.x - (x + width / 2);
  const dy = destination.y - (y + height / 2);
  label.animate(
    [
      { transform: "scale(.7)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { ...points.appear, easing: "ease-out", fill: "backwards" },
  );
  label.animate(
    [
      { transform: "none" },
      { transform: `translate(${dx}px, ${dy}px) scale(.5)` },
    ],
    { ...points.fly, easing: smooth, fill: "forwards" },
  );
  label.animate([{ opacity: 1 }, { opacity: 0 }], {
    ...points.fade,
    fill: "forwards",
  });
}

function animateReaction({
  svg,
  layer,
  label,
  radius,
  result,
}: {
  svg: SVGSVGElement;
  layer: SVGGElement;
  label: HTMLElement;
  radius: number;
  result: Reaction;
}) {
  const accepted = result.kind === "answer";

  const template = element<HTMLTemplateElement>("#paw");
  const paw = document.importNode(
    element<SVGGElement>("g", template.content),
    true,
  );
  svg.append(paw);
  const timing = accepted ? highlight : erasure;
  const sweep = {
    delay: timing.sweep.delay,
    duration: timing.sweep.duration,
    easing: smooth,
    fill: "both",
  } satisfies KeyframeAnimationOptions;
  // Clip against the ink itself. Leave room for stroke caps and the paw's overhang.
  const clip = accepted ? ["100%", "0%"] : ["-9px", "calc(100% + 13px)"];
  layer.animate(
    clip.map((right) => ({
      clipPath: `inset(-50px ${right} -50px -20px) fill-box`,
    })),
    sweep,
  );
  paw.animate(
    Array.from({ length: 17 }, (_, i) => {
      const x = (i / 8 - 1) * (accepted ? 1 : -1);
      const y = 14 * x * x - (accepted ? 24 : 4);
      const pose = accepted
        ? "rotate(33deg) scale(.98)"
        : "rotate(-45deg) scale(1.07)";
      return { transform: `translate(${x * radius}px, ${y}px) ${pose}` };
    }),
    sweep,
  );
  const { delay, duration } = timing.paw;
  paw.animate(
    [
      { opacity: 0, easing: "ease-out" },
      { opacity: 1, offset: pawFade.enter / duration },
      {
        opacity: 1,
        offset: 1 - pawFade.exit / duration,
        easing: "ease-in-out",
      },
      { opacity: 0 },
    ],
    { delay, duration },
  );

  if (accepted) flyPoints(label, result.destination);
  else {
    eraserDust(svg, radius, sweep);
    layer.animate(
      Array.from({ length: 25 }, (_, i) => {
        const t = i / 24;
        const dx = -9 * Math.sin(t * 4.8 * Math.PI) * (1 - t) ** 1.17;
        return { transform: `translateX(${dx}px)` };
      }),
      erasure.shake,
    );
    label.animate([{ opacity: 1 }, { opacity: 0 }], {
      ...erasure.noticeFade,
      fill: "forwards",
    });
  }
}
