import {
  answerPoints,
  compareFinishes,
  type ResultAnswer,
  totalScore,
} from "../../rules/round.ts";
import { type Spielzettel, roundEvent } from "../../rules/spielzettel.ts";
import { finishColumn } from "./comparison.ts";
import {
  element,
  eventSummary,
  isogramLabel,
  moveNames,
  spelledWord,
} from "./view.ts";

import "./finish-result.css";

type PlayerResult = {
  answers: readonly ResultAnswer[];
  optimal?: readonly ResultAnswer[];
  isograms?: readonly string[];
  record: Pick<Spielzettel, "center" | "details">;
};

export function showFinish(result: PlayerResult) {
  const body = element("#comparison-body");
  showPlayerResult(result, {
    heading: element("#finish h2"),
    body,
    sharing: [element("#share-finish"), element("#share-help")],
  });
  body.append(element("#today"));
}

export function showSavedFinish(result: PlayerResult) {
  const finish = element("#saved-finish");
  showPlayerResult(result, {
    heading: element("h2", finish),
    body: element("h2 + div", finish),
  });
  finish.scrollTop = 0;
}

function showPlayerResult(
  { answers, optimal, isograms, record: { center, details } }: PlayerResult,
  {
    heading,
    body,
    sharing = [],
  }: { heading: HTMLElement; body: HTMLElement; sharing?: HTMLElement[] },
) {
  heading.textContent =
    optimal && compareFinishes(answers, optimal) === 0
      ? "Perfekt gespielt!"
      : "Astrein!";
  const card = document.createElement("div");
  card.className = "comparison player-comparison";
  const header = document.createElement("div");
  header.className = "comparison-header";
  header.append(finishColumn("Du", answers));
  if (optimal) header.append(finishColumn("Optimum", optimal));

  const columns = document.createElement("div");
  columns.className = "comparison-columns";
  columns.id = `${body.id || "saved"}-words`;

  const scale = Math.max(
    totalScore(answers),
    optimal ? totalScore(optimal) : 0,
  );
  const player = document.createElement("div");
  const played = scoreList("Deine Wörter", answers, center, scale);
  player.append(played);
  if (details) showPlayingTime(player, played, details, columns.id);
  columns.append(player);
  if (optimal) {
    const best = document.createElement("div");
    best.append(scoreList("Optimale Lösung", optimal, center, scale));
    const others = isograms?.filter(
      (isogram) => !optimal.some(({ word }) => word === isogram),
    );
    if (others?.length)
      best.append(
        otherIsograms(
          others,
          center,
          optimal.some(({ isogram }) => isogram),
        ),
      );
    columns.append(best);
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "comparison-toggle";
  const label = document.createElement("span");
  label.textContent = optimal ? "Wörter vergleichen" : "Deine Wörter";
  toggle.append(label);
  toggle.setAttribute("aria-controls", columns.id);
  setExpanded(toggle, false, columns);
  toggle.onclick = () => {
    const expanded = toggle.ariaExpanded !== "true";
    setExpanded(toggle, expanded, columns);
    if (expanded) toggle.scrollIntoView({ block: "nearest" });
  };
  header.append(toggle);
  card.append(header, columns);
  body.replaceChildren(card, ...sharing);
}

function setExpanded(
  toggle: HTMLButtonElement,
  expanded: boolean,
  ...panels: HTMLElement[]
) {
  toggle.ariaExpanded = String(expanded);
  for (const panel of panels) panel.hidden = !expanded;
}

function isogramLink(word: string, center: string) {
  const link = document.createElement("a");
  link.href = `https://www.duden.de/suchen/dudenonline/${word.toLowerCase()}`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.ariaLabel = `${word}, Isogramm, im Duden suchen (neuer Tab)`;
  link.append(spelledWord(word, center, true));
  return link;
}

function scoreList(
  label: string,
  answers: readonly ResultAnswer[],
  center: string,
  scale: number,
) {
  const list = document.createElement("ol");
  list.setAttribute("role", "list");
  list.ariaLabel = label;
  list.className = "comparison-words";
  let score = 0;
  for (const answer of answers) {
    const row = document.createElement("li");
    const word = document.createElement("div");
    word.className = "comparison-word";
    const points = document.createElement("span");
    points.textContent = `+${answer.points}`;
    word.append(
      answer.isogram
        ? isogramLink(answer.word, center)
        : spelledWord(answer.word, center, false),
      points,
    );

    score += answer.points;
    const running = document.createElement("div");
    running.className = "comparison-running";
    const bar = document.createElement("meter");
    bar.ariaLabel = "Laufender Punktestand";
    bar.setAttribute("aria-valuetext", `${score} Punkte`);
    bar.max = scale;
    bar.value = score;
    const value = document.createElement("span");
    value.ariaHidden = "true";
    value.textContent = String(score);
    running.append(bar, value);
    row.append(word, running);
    list.append(row);
  }
  return list;
}

// An optimum can leave out some isograms or all of them. List those below it.
function otherIsograms(
  words: readonly string[],
  center: string,
  optimumHasSome: boolean,
) {
  const single = words.length === 1;
  const more = optimumHasSome ? (single ? "Weiteres " : "Weitere ") : "";
  const label = more + isogramLabel(words.length);
  const section = document.createElement("div");
  section.className = "other-isograms";
  const heading = document.createElement("p");
  const points = document.createElement("span");
  points.textContent = `${single ? "" : "je\u00a0"}+${answerPoints(words[0])}`;
  heading.append(label, " ", points);
  const list = document.createElement("ol");
  list.setAttribute("role", "list");
  list.ariaLabel = label;
  for (const word of words) {
    const row = document.createElement("li");
    row.append(isogramLink(word, center));
    list.append(row);
  }
  section.append(heading, list);
  return section;
}

const moves = {
  [roundEvent.shuffle]: {
    label: moveNames[roundEvent.shuffle],
    color: "shuffle",
    path: "M2 5h2c4 0 4 8 9 8h3m-3-3 3 3-3 3M2 13h2c2 0 3-1 4-2m2-4c1-1 2-2 4-2h2m-3-3 3 3-3 3",
  },
  [roundEvent.duplicate]: {
    label: moveNames[roundEvent.duplicate],
    color: "duplicate",
    path: "M2 6h10v10H2zM6 4V2h10v10h-2",
  },
  [roundEvent.rejected]: {
    label: moveNames[roundEvent.rejected],
    color: "rejected",
    path: "M17 9a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM6 6l6 6m0-6-6 6",
  },
};

type Move = (typeof moves)[keyof typeof moves];

function showPlayingTime(
  player: HTMLElement,
  played: HTMLOListElement,
  details: NonNullable<Spielzettel["details"]>,
  id: string,
) {
  const { minutes } = details;
  const time = `${minutes}\u00a0Min.`;
  const groups: { panel: HTMLElement; close?: () => void }[] = [];

  if ("events" in details) {
    const rows = [...played.children];
    let rowIndex = 0;
    let gap: Move[] = [];
    for (const event of details.events) {
      switch (event) {
        case roundEvent.answer:
          if (gap.length) {
            const group = moveGroup(gap, `${id}-moves-${rowIndex}`);
            rows[rowIndex].prepend(group.panel);
            groups.push(group);
          }
          rowIndex++;
          gap = [];
          break;
        case roundEvent.shuffle:
        case roundEvent.duplicate:
        case roundEvent.rejected:
          gap.push(moves[event]);
          break;
      }
    }
  } else {
    const totals = document.createElement("p");
    totals.id = `${id}-moves`;
    totals.className = "comparison-totals";
    totals.textContent = eventSummary(details);
    player.append(totals);
    groups.push({ panel: totals });
  }

  if (!groups.length) {
    const duration = document.createElement("p");
    duration.className = "comparison-time";
    duration.textContent = time;
    player.append(duration);
    return;
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "comparison-time";
  toggle.textContent = time;
  toggle.ariaLabel = `Spielverlauf, ${minutes} ${minutes === 1 ? "Minute" : "Minuten"}`;
  const panels = groups.map(({ panel }) => panel);
  setExpanded(toggle, false, ...panels);
  toggle.setAttribute(
    "aria-controls",
    panels.map((panel) => panel.id).join(" "),
  );
  toggle.onclick = () => {
    const expanded = toggle.ariaExpanded !== "true";
    setExpanded(toggle, expanded, ...panels);
    if (!expanded) for (const group of groups) group.close?.();
    toggle.scrollIntoView({ block: "nearest" });
  };
  player.append(toggle);
}

function moveGroup(gap: readonly Move[], id: string) {
  const panel = document.createElement("div");
  panel.className = "comparison-moves";
  panel.id = id;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.ariaLabel = `Spielzüge: ${gap.map(({ label }) => label).join(", ")}`;
  const labels = document.createElement("ol");
  labels.id = `${id}-labels`;
  labels.role = "list";
  labels.ariaLabel = "Spielzüge";
  toggle.setAttribute("aria-controls", labels.id);

  for (const { label, color, path } of gap) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.classList.add(color);
    icon.setAttribute("viewBox", "0 0 18 18");
    icon.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    );
    shape.setAttribute("d", path);
    icon.append(shape);
    toggle.append(icon);
    const item = document.createElement("li");
    item.textContent = label;
    labels.append(item);
  }

  function expand(expanded: boolean) {
    setExpanded(toggle, expanded, labels);
  }
  expand(false);
  toggle.onclick = () => expand(toggle.ariaExpanded !== "true");
  panel.append(toggle, labels);
  return { panel, close: () => expand(false) };
}
