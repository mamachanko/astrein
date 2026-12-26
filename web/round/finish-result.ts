import { compareFinishes, type ResultAnswer } from "../../rules/round.ts";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import { finishColumn, wordDisclosure } from "./comparison.ts";
import { element, eventSequence, eventSummary, germanDate } from "./view.ts";

function roundDetails(details: NonNullable<Spielzettel["details"]>) {
  const history = document.createElement("details");
  const title = document.createElement("summary");
  title.textContent = `Spielverlauf · ${details.minutes} Min.`;
  const totals = document.createElement("p");
  totals.textContent = eventSummary(details);
  history.append(title, totals);
  history.ontoggle = () => {
    if (!history.open) return;
    history.ontoggle = null;
    const sequence = document.createElement("p");
    sequence.textContent =
      "events" in details
        ? eventSequence(details.events)
        : "Nur Summen, keine Reihenfolge.";
    history.append(sequence);
  };
  return history;
}

type PlayerResult = {
  answers: readonly ResultAnswer[];
  optimal?: readonly ResultAnswer[];
  record: Pick<Spielzettel, "center" | "details"> & { date?: string };
};

export function showFinish(result: PlayerResult) {
  const { date } = result.record;
  const finish = element("#finish");
  element(".result-date", finish).textContent = date
    ? `Dein Ergebnis · ${germanDate(date)}`
    : "Dein Ergebnis";
  const body = element("#comparison-body");
  showPlayerResult(result, {
    heading: element("h2", finish),
    body,
    share: element("#share-finish"),
  });
  body.append(element("#today"));
}

export function showSavedFinish(result: PlayerResult) {
  const finish = element("#saved-finish");
  showPlayerResult(result, {
    heading: element("h2", finish),
    body: element("div", finish),
  });
  finish.scrollTop = 0;
}

function showPlayerResult(
  { answers, optimal, record: { center, details } }: PlayerResult,
  {
    heading,
    body,
    share,
  }: { heading: HTMLElement; body: HTMLElement; share?: HTMLElement },
) {
  heading.textContent =
    optimal && compareFinishes(answers, optimal) === 0
      ? "Perfekt gespielt!"
      : "Astrein!";
  const panel = document.createElement("div");
  panel.className = "comparison";
  panel.append(finishColumn("Du", answers));
  if (optimal) panel.append(finishColumn("Optimum", optimal));
  body.replaceChildren(panel, wordDisclosure("Deine Wörter", answers, center));
  if (optimal) body.append(wordDisclosure("Optimale Lösung", optimal, center));
  if (share) body.append(share);
  if (details) body.append(roundDetails(details));
}
