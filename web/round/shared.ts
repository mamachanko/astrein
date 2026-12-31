import { countIsograms } from "../../rules/round.ts";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import { finishColumn, roundDisclosure, wordDisclosure } from "./comparison.ts";
import { prepareOffline } from "./offline.ts";
import { textButton } from "./selection.ts";
import { readSpielzettel } from "./spielzettel-url.ts";
import { reload } from "./version.ts";
import {
  element,
  eventSequence,
  eventSummary,
  findRow,
  germanDate,
  isogramLabel,
  wordCount,
} from "./view.ts";
import "./shared.css";

export function showSharedRound(route: string) {
  const main = element("main");
  main.id = "shared";
  element("h1").replaceChildren(element("#wordmark"));
  element("#roswitha").replaceWith(element("#roswitha img"));
  element("#save-warning").remove();
  window.addEventListener("hashchange", () => render(route));
  // Only someone who already plays has a stored game to keep up to date.
  if (navigator.serviceWorker?.controller)
    void prepareOffline(element("#offline"), offerVersion);
  return render(route);
}

function offerVersion() {
  if (document.querySelector("#reload")) return;
  const offer = textButton("Neue Version da! Neu laden?");
  offer.id = "reload";
  offer.onclick = reload;
  element("main").before(offer);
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
    if (!record.details) return showDetails(null);
    details.remove();
    element("#shared-result").append(roundDisclosure(record.details));
    return;
  }
  showDetails(record.details);
  element("#score").textContent = `${score} Punkte`;
  element("#shared-count").textContent = wordCount(answers.length);
  const isograms = countIsograms(answers);
  element("#isograms").textContent = `${isograms} ${isogramLabel(isograms)}`;

  const reveal = element("#reveal");
  const words = element("#words");
  reveal.ariaExpanded = "false";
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
  summary.textContent = `${minutes} ${minutes === 1 ? "Minute" : "Minuten"} · ${eventSummary(details)}`;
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
    text.textContent = eventSequence(details.events);
  };
}
