import { canAnimateDraft } from "./draft.ts";
import { showFeedback } from "./lettering.ts";
import { element } from "./view.ts";

const namespace = "http://www.w3.org/2000/svg";

const highlight = {
  sweep: { delay: 15, duration: 295 },
  paw: { delay: 0, duration: 413 },
  dismiss: 1200,
};
const erasure = {
  shake: 355,
  sweep: { delay: 1030, duration: 390 },
  paw: { delay: 955, duration: 565 },
  noticeFade: { delay: 1410, duration: 140 },
};
const pawFade = { enter: 65, exit: 95 };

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

type Reaction =
  | { kind: "answer"; points: number; finishing: boolean }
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
  const half = radius + 24;
  svg.setAttribute("viewBox", `${-half} -46 ${2 * half} 79`);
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
  // The finish starts fading the entry at 243 ms.
  const speed = accepted && result.finishing ? 2 : 1;
  const timing = accepted ? highlight : erasure;
  const sweep = {
    delay: timing.sweep.delay,
    duration: timing.sweep.duration / speed,
    easing: "cubic-bezier(.333,0,.667,1)",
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
    { delay, duration: duration / speed },
  );

  if (!accepted) {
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
