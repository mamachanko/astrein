import { countIsograms } from "../../rules/round.ts";
import {
  countEvents,
  roundEvent,
  type Spielzettel,
} from "../../rules/spielzettel.ts";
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
  const result = route === "1" && (await readSpielzettel(hash));
  if (hash !== location.hash) return;
  main.replaceChildren(
    element("#title"),
    element<HTMLTemplateElement>("#shared-round").content.cloneNode(true),
  );
  if (!result) {
    element("header").remove();
    const warning = element("section", main);
    warning.setAttribute("role", "alert");
    warning.textContent =
      "Dieser Spielzettel ist beschädigt oder wird nicht unterstützt. Bitte frag nach dem Originalbild.";
    return;
  }
  const { record, answers, score } = result;
  const date = element<HTMLTimeElement>("time");
  date.dateTime = record.date;
  date.textContent = germanDate(record.date);
  element("#score").textContent = `${score} Punkte`;
  element("#shared-count").textContent = wordCount(answers.length);
  const isograms = countIsograms(answers);
  element("#isograms").textContent = `${isograms} ${isogramLabel(isograms)}`;

  showDetails(record.details);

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
