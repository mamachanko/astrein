import { compareFinishes, type ResultAnswer } from "../../rules/round.ts";
import {
  countEvents,
  roundEvent,
  type Spielzettel,
} from "../../rules/spielzettel.ts";
import { finishColumn, wordDisclosure } from "./comparison.ts";
import { element, germanDate } from "./view.ts";

function roundDetails(details: NonNullable<Spielzettel["details"]>) {
  const history = document.createElement("details");
  const title = document.createElement("summary");
  title.textContent = `Spielverlauf · ${details.minutes} Min.`;
  const totals = document.createElement("p");
  const { shuffles, duplicates, rejected } =
    "counts" in details ? details.counts : countEvents(details.events);
  totals.textContent = `${shuffles}× gemischt · ${duplicates}× doppelt · ${rejected}× abgelehnt`;
  history.append(title, totals);
  history.ontoggle = () => {
    if (!history.open) return;
    history.ontoggle = null;
    const sequence = document.createElement("p");
    let accepted = 0;
    sequence.textContent =
      "events" in details
        ? Array.from(details.events, (event) => {
            if (event === roundEvent.answer) return `${++accepted}. Wort`;
            if (event === roundEvent.shuffle) return "Gemischt";
            if (event === roundEvent.duplicate) return "Doppelt";
            return "Abgelehnt";
          }).join(" → ")
        : "Nur Summen, keine Reihenfolge.";
    history.append(sequence);
  };
  return history;
}

export function showFinish({
  answers,
  optimal,
  record,
}: {
  answers: readonly ResultAnswer[];
  optimal?: readonly ResultAnswer[];
  record: Pick<Spielzettel, "center" | "details"> & { date?: string };
}) {
  const { date, center, details } = record;
  const finish = element("#finish");
  element(".result-date", finish).textContent = date
    ? `Dein Ergebnis · ${germanDate(date)}`
    : "Dein Ergebnis";
  element("h2", finish).textContent =
    optimal && compareFinishes(answers, optimal) === 0
      ? "Perfekt gespielt!"
      : "Astrein!";
  const panel = document.createElement("div");
  panel.className = "comparison";
  panel.append(finishColumn("Du", answers));
  if (optimal) panel.append(finishColumn("Optimum", optimal));
  const body = element("#comparison-body");
  body.append(panel, wordDisclosure("Deine Wörter", answers, center));
  if (optimal) body.append(wordDisclosure("Optimale Lösung", optimal, center));
  body.append(element("#share-finish"));
  if (details) body.append(roundDetails(details));
  body.append(element("#today"));
}
