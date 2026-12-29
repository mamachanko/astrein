// PROTOTYPE, round four. Tight rows below the optimal words, marked with the
// whole board in its own colors. Earlier rounds are kept in
// isogramme-round1…3.prototype.html.
import { findRow } from "./view.ts";
import "./isogram-variants.css";

export const variants = {
  1: "True copy",
  2: "Flat",
  3: "Shared lines",
  4: "On cobalt",
  5: "Last round",
} as const;
export type Variant = keyof typeof variants;

type Context = {
  isograms: readonly string[];
  optimal: readonly string[];
  center: string;
  card: HTMLElement;
  columns: HTMLElement;
};

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...children: (Node | string)[]
) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

const hex =
  "M32-44Q44-26 54-6Q57 0 54 6Q44 26 32 44Q28 49 22 49Q0 51-22 49Q-28 49-32 44Q-44 26-54 6Q-57 0-54-6Q-44-26-32-44Q-28-49-22-49Q0-51 22-49Q28-49 32-44Z";
// Outer tiles first, so the center's dark outline stays on top.
function board(pitch: number, tile: (center: boolean) => string) {
  const x = pitch * 0.86;
  const y = pitch / 2;
  return [
    [0, -pitch],
    [-x, -y],
    [x, -y],
    [-x, y],
    [x, y],
    [0, pitch],
    [0, 0],
  ]
    .map(
      ([x, y]) =>
        `<g transform="translate(${x} ${y})">${tile(x === 0 && y === 0)}</g>`,
    )
    .join("");
}
const drawing = (width: number, top: number, bottom: number, body: string) =>
  `<svg aria-hidden="true" viewBox="${-width} ${-top} ${2 * width} ${top + bottom}">${body}</svg>`;
const face = (center: boolean) => (center ? "var(--red)" : "var(--paper)");
const line = (center: boolean) => (center ? "var(--night)" : "var(--ink)");

export const marks: Record<Variant, string> = {
  // Separate tiles, each with its outline and heavier lower edge.
  1: drawing(
    174,
    186,
    204,
    board(
      130,
      (center) =>
        `<g stroke="${line(center)}" stroke-width="13"><path d="${hex}" transform="translate(0 16)" fill="${line(center)}"/><path d="${hex}" fill="${face(center)}"/></g>`,
    ),
  ),
  // The same without the lower edge, which leaves room for more white.
  2: drawing(
    168,
    182,
    182,
    board(
      124,
      (center) =>
        `<path d="${hex}" stroke="${line(center)}" stroke-width="15" fill="${face(center)}"/>`,
    ),
  ),
  // One line between neighbors, like a honeycomb with a single lower edge.
  3: drawing(
    166,
    176,
    196,
    `<g stroke="var(--ink)" stroke-width="32" fill="var(--ink)">${board(112, () => `<path d="${hex}"/><path d="${hex}" transform="translate(0 20)"/>`)}</g>${board(112, (center) => `<path d="${hex}" fill="${face(center)}"/>`)}`,
  ),
  // White and coral tiles lying on one cobalt hexagon.
  4: drawing(
    172,
    184,
    184,
    `<path d="M32-161L128-105L150-56V56L128 105L32 161H-32L-128 105L-150 56V-56L-128-105L-32-161Z" fill="var(--ink)" stroke="var(--ink)" stroke-width="42" stroke-linejoin="round"/>${board(112, (center) => `<path d="${hex}" fill="${face(center)}"/>`)}`,
  ),
  5: drawing(
    156,
    166,
    166,
    board(
      114,
      (center) =>
        `<path d="${hex}" fill="${center ? "var(--red)" : "var(--ink)"}"/>`,
    ),
  ),
};

function heading(words: number, more: boolean) {
  const label =
    words === 1
      ? `${more ? "Weiteres " : ""}Isogramm`
      : `${more ? "Weitere " : ""}Isogramme`;
  return make(
    "p",
    "isogram-heading",
    make("span", "", label),
    make("span", "isogram-points", words === 1 ? "+10" : "je\u00a0+10"),
  );
}

function wordList(words: readonly string[], center: string) {
  const list = make("ol", "isogram-words");
  list.role = "list";
  for (const word of words) {
    const text = findRow({ word, points: 10 }, center, true).firstElementChild;
    if (text) list.append(make("li", "", text));
  }
  return list;
}

export function showIsograms(
  variant: Variant,
  { isograms, optimal, center, card, columns }: Context,
) {
  card.dataset.variant = String(variant);
  for (const stars of card.querySelectorAll(".comparison-header [role=img]"))
    stars.remove();

  const solution = columns.lastElementChild;
  if (!solution) throw new Error("Missing optimum");
  const column = make("div", "optimum-column");
  solution.replaceWith(column);
  column.append(solution);

  const rest = isograms.filter((word) => !optimal.includes(word));
  if (rest.length) {
    const list = wordList(rest, center);
    const section = make(
      "section",
      "isograms-below",
      heading(rest.length, rest.length < isograms.length),
      list,
    );
    column.append(section);
  }

  for (const mark of card.querySelectorAll("sup")) {
    mark.parentElement?.classList.add("isogram");
    mark.innerHTML = marks[variant];
  }
}
