import {
  countIsograms,
  type ResultAnswer,
  totalScore,
} from "../../rules/round.ts";
import { findRow, isogramLabel, wordLabel } from "./view.ts";
import "./comparison.css";

export function finishColumn(label: string, answers: readonly ResultAnswer[]) {
  const section = document.createElement("section");
  section.setAttribute("aria-label", label);
  const title = document.createElement("h3");
  title.textContent = label;
  const count = document.createElement("strong");
  count.textContent = String(answers.length);
  const stats = document.createElement("div");
  const points = document.createElement("b");
  points.textContent = String(totalScore(answers));
  const isograms = document.createElement("b");
  const number = countIsograms(answers);
  isograms.textContent = String(number);
  stats.append(
    points,
    " Punkte",
    document.createElement("br"),
    isograms,
    ` ${isogramLabel(number)}`,
  );
  section.append(title, count, wordLabel(answers.length), stats);
  return section;
}

export function wordDisclosure(
  label: string,
  answers: readonly ResultAnswer[],
  center: string,
  onToggle?: (expanded: boolean) => void,
) {
  const section = document.createElement("section");
  section.className = "word-disclosure";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = `${label} anzeigen`;
  toggle.ariaExpanded = "false";
  const list = document.createElement("ol");
  list.setAttribute("aria-label", label);
  list.hidden = true;
  toggle.onclick = () => {
    if (!list.childElementCount) {
      for (const answer of answers) {
        const row = findRow(answer, center);
        if (answer.isogram) {
          const star = document.createElement("sup");
          star.setAttribute("role", "img");
          star.setAttribute("aria-label", "Isogramm");
          row.firstElementChild?.append(star);
        }
        list.append(row);
      }
    }
    list.hidden = !list.hidden;
    toggle.ariaExpanded = String(!list.hidden);
    toggle.textContent = label + (list.hidden ? " anzeigen" : " ausblenden");
    onToggle?.(!list.hidden);
  };
  section.append(toggle, list);
  return section;
}
