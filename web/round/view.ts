import type { Answer } from "../../rules/round.ts";
import {
  countEvents,
  roundEvent,
  type Spielzettel,
} from "../../rules/spielzettel.ts";

export function element<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const match = root.querySelector<T>(selector);
  if (!match) throw new Error(`Missing round element: ${selector}`);
  return match;
}

// WebKit rings a dialog's first control even when a tap opened it.
export function openDialog(dialog: HTMLDialogElement, { detail }: MouseEvent) {
  dialog.showModal();
  if (detail) dialog.focus();
}

export function germanDate(date: string) {
  return date.split("-").reverse().join(".");
}

export function spelledWord(
  word: string,
  center: string,
  markIsogram: boolean,
) {
  const spelling = document.createElement("div");
  const parts = word.split(new RegExp(`(${center}+)`));
  for (const part of parts) {
    if (part.startsWith(center)) {
      const accent = document.createElement("span");
      accent.className = "accent";
      accent.textContent = part;
      spelling.append(accent);
    } else spelling.append(part);
  }
  if (markIsogram) {
    const mark = document.createElement("span");
    mark.className = "isogram";
    mark.setAttribute("role", "img");
    mark.setAttribute("aria-label", "Isogramm");
    spelling.append(mark);
  }
  return spelling;
}

export function pointsSpan(value: number) {
  const points = document.createElement("span");
  points.textContent = `+${value}`;
  return points;
}

export function findRow(answer: Answer, center: string, markIsogram = false) {
  const row = document.createElement("li");
  row.append(
    spelledWord(answer.word, center, markIsogram),
    pointsSpan(answer.points),
  );
  return row;
}

export function wordLabel(words: number) {
  return words === 1 ? "Wort" : "Wörter";
}

export function wordCount(words: number) {
  return `${words} ${wordLabel(words)}`;
}

export function isogramLabel(isograms: number) {
  return isograms === 1 ? "Isogramm" : "Isogramme";
}

export function eventSummary(details: NonNullable<Spielzettel["details"]>) {
  const { shuffles, duplicates, rejected } =
    "counts" in details ? details.counts : countEvents(details.events);
  return `${shuffles}× gemischt · ${duplicates}× doppelt · ${rejected}× abgelehnt`;
}

export const moveNames = {
  [roundEvent.shuffle]: "Gemischt",
  [roundEvent.duplicate]: "Doppelt",
  [roundEvent.rejected]: "Abgelehnt",
};

export function eventSequence(events: string) {
  let accepted = 0;
  return Array.from(events, (event) => {
    if (event === roundEvent.answer) return `${++accepted}. Wort`;
    if (event === roundEvent.shuffle || event === roundEvent.duplicate)
      return moveNames[event];
    return moveNames[roundEvent.rejected];
  }).join(" → ");
}
