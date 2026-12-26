import { countIsograms } from "../../rules/round.ts";
import {
  countEvents,
  roundEvent,
  type Spielzettel,
} from "../../rules/spielzettel.ts";
import { finishColumn, wordDisclosure } from "./comparison.ts";
import { readSpielzettel } from "./spielzettel-url.ts";
import {
  element,
  findRow,
  germanDate,
  isogramLabel,
  wordCount,
} from "./view.ts";
import "./shared.css";

export function showSharedRound(route: string) {
  const main = element("main");
  main.id = "shared";
  element("h1").replaceChildren(element("#help img"));
  element("#roswitha").replaceWith(element("#roswitha img"));
  element("#save-warning").remove();
  window.addEventListener("hashchange", () => render(route));
  return render(route);
}

async function render(route: string) {
  const main = element("main");
  main.replaceChildren(element("#title"));
  document.title = "Spielzettel – Astrein";

  const hash = location.hash;
  const result =
    (route === "1" || route === "2") && (await readSpielzettel(hash));
  if (hash !== location.hash) return;
  main.replaceChildren(
    element("#title"),
    element<HTMLTemplateElement>("#shared-round").content.cloneNode(true),
  );
  const details = element("#shared-details");
  if (!result || String(result.record.v) !== route) {
    details.setAttribute("role", "alert");
    details.textContent =
      "Dieser Spielzettel ist beschädigt oder wird nicht unterstützt. Bitte frag nach dem Originalbild.";
    return;
  }
  const { record, answers, score, optimal } = result;
  const template = element<HTMLTemplateElement>(
    optimal ? "#shared-comparison" : "#shared-legacy",
  );
  details.before(template.content.cloneNode(true));
  const date = element<HTMLTimeElement>("time");
  date.dateTime = record.date;
  date.textContent = germanDate(record.date);
  showDetails(record.details);
  if (optimal) {
    const panel = element(".comparison");
    const cover = element("section", panel);
    const revealed = finishColumn("Optimum", optimal);
    panel.prepend(finishColumn("Gespielt", answers));
    panel.after(
      wordDisclosure("Gespielte Wörter", answers, record.center),
      wordDisclosure("Optimale Lösung", optimal, record.center, (expanded) => {
        if (expanded) cover.replaceWith(revealed);
        else revealed.replaceWith(cover);
      }),
    );
    return;
  }
  element("#score").textContent = `${score} Punkte`;
  element("#shared-count").textContent = wordCount(answers.length);
  const isograms = countIsograms(answers);
  element("#isograms").textContent = `${isograms} ${isogramLabel(isograms)}`;

  const reveal = element("#reveal");
  const words = element("#words");
  reveal.onclick = () => {
    if (!words.childElementCount)
      words.append(...answers.map((answer) => findRow(answer, record.center)));
    words.hidden = !words.hidden;
    reveal.setAttribute("aria-expanded", String(!words.hidden));
    reveal.textContent = words.hidden ? "Wörter zeigen" : "Wörter ausblenden";
  };
}

function showDetails(details: Spielzettel["details"]) {
  const summary = element("#details");
  if (details === null) {
    summary.textContent = "Keine Rundendetails verfügbar.";
    return;
  }
  const { minutes } = details;
  const { shuffles, duplicates, rejected } =
    "counts" in details ? details.counts : countEvents(details.events);
  summary.textContent = `${minutes} ${minutes === 1 ? "Minute" : "Minuten"} · ${shuffles}× gemischt · ${duplicates}× doppelt · ${rejected}× abgelehnt`;
  if ("counts" in details) {
    summary.append(
      document.createElement("br"),
      "Nur Summen, keine Reihenfolge.",
    );
    return;
  }

  const sequence = element("#sequence");
  sequence.hidden = false;
  sequence.ontoggle = () => {
    const text = element("p", sequence);
    if (!sequence.hasAttribute("open") || text.textContent) return;
    let accepted = 0;
    text.textContent = Array.from(details.events, (event) => {
      if (event === roundEvent.answer) return `${++accepted}. Wort`;
      if (event === roundEvent.shuffle) return "Gemischt";
      if (event === roundEvent.duplicate) return "Doppelt";
      return "Abgelehnt";
    }).join(" → ");
  };
}
