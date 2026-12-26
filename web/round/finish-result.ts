import { compareFinishes, type ResultAnswer } from "../../rules/round.ts";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import { finishColumn, roundDisclosure, wordDisclosure } from "./comparison.ts";
import { element } from "./view.ts";

type PlayerResult = {
  answers: readonly ResultAnswer[];
  optimal?: readonly ResultAnswer[];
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
  { answers, optimal, record: { center, details } }: PlayerResult,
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
  const panel = document.createElement("div");
  panel.className = "comparison";
  panel.append(finishColumn("Du", answers));
  if (optimal) panel.append(finishColumn("Optimum", optimal));
  body.replaceChildren(
    panel,
    ...sharing,
    wordDisclosure("Deine Wörter", answers, center),
  );
  if (optimal) body.append(wordDisclosure("Optimale Lösung", optimal, center));
  if (details) body.append(roundDisclosure(details));
}
