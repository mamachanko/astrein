import type { Answer } from "../../rules/round.ts";

export function element<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const match = root.querySelector<T>(selector);
  if (!match) throw new Error(`Missing round element: ${selector}`);
  return match;
}

export function germanDate(date: string) {
  return date.split("-").reverse().join(".");
}

export function findRow(answer: Answer, center: string | undefined) {
  const row = document.createElement("li");
  const points = document.createElement("span");
  points.textContent = `+${answer.points}`;
  const spelling = document.createElement("div");
  const parts = center
    ? answer.word.split(new RegExp(`(${center}+)`))
    : [answer.word];
  for (const part of parts) {
    if (center && part.startsWith(center)) {
      const accent = document.createElement("span");
      accent.className = "accent";
      accent.textContent = part;
      spelling.append(accent);
    } else spelling.append(part);
  }
  row.append(spelling, points);
  return row;
}

export function wordCount(words: number) {
  return `${words} ${words === 1 ? "Wort" : "Wörter"}`;
}
