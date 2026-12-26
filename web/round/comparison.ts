import {
  countIsograms,
  type ResultAnswer,
  totalScore,
} from "../../rules/round.ts";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import {
  eventSequence,
  eventSummary,
  findRow,
  isogramLabel,
  wordLabel,
} from "./view.ts";
import "./comparison.css";

export function finishColumn(label: string, answers: readonly ResultAnswer[]) {
  const section = document.createElement("section");
  section.setAttribute("aria-label", label);
  const title = document.createElement("h3");
  title.textContent = label;
  const count = document.createElement("strong");
  count.textContent = String(answers.length);
  const stats = document.createElement("div");
  stats.append(`${totalScore(answers)} Punkte`);
  const isograms = countIsograms(answers);
  if (isograms) {
    const stars = document.createElement("span");
    stars.role = "img";
    stars.ariaLabel = `${isograms} ${isogramLabel(isograms)}`;
    stars.textContent = "✦".repeat(isograms);
    stats.append(" ", stars);
  }
  section.append(title, count, wordLabel(answers.length), stats);
  return section;
}

function disclosure(
  label: string,
  content: () => Node[],
  onToggle?: (expanded: boolean) => void,
) {
  const section = document.createElement("section");
  section.className = "disclosure";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = label;
  toggle.ariaExpanded = "false";
  const panel = document.createElement("div");
  panel.hidden = true;
  toggle.onclick = () => {
    if (!panel.childElementCount) panel.append(...content());
    panel.hidden = !panel.hidden;
    toggle.ariaExpanded = String(!panel.hidden);
    onToggle?.(!panel.hidden);
  };
  section.append(toggle, panel);
  return section;
}

export function wordDisclosure(
  label: string,
  answers: readonly ResultAnswer[],
  center: string,
  onToggle?: (expanded: boolean) => void,
) {
  function list() {
    const list = document.createElement("ol");
    list.setAttribute("aria-label", label);
    list.append(
      ...answers.map((answer) => findRow(answer, center, answer.isogram)),
    );
    return [list];
  }
  return disclosure(label, list, onToggle);
}

export function roundDisclosure(details: NonNullable<Spielzettel["details"]>) {
  return disclosure(`Spielverlauf · ${details.minutes}\u00a0Min.`, () =>
    [
      eventSummary(details),
      "events" in details
        ? eventSequence(details.events)
        : "Nur Summen, keine Reihenfolge.",
    ].map((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      return paragraph;
    }),
  );
}
