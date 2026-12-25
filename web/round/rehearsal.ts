import { Round } from "../../rules/round.ts";
import { openDaily } from "./daily-game.ts";
import { printSpielzettel } from "./print.ts";
import { nativePromptOpen, showShare } from "./sharing.ts";
import { testEdition } from "./test-edition.ts";
import { element } from "./view.ts";

const fixedPuzzle = {
  letters: "WAENRTS",
  center: "S",
  corpus: new Set([
    "NEST",
    "REST",
    "WEST",
    "STRESS",
    "STERN",
    "WARTENS",
    "WASSER",
    "STERNWARTE",
    "STRASSEN",
    "RASEN",
    "TASSEN",
    "WESEN",
    "WESTEN",
    "STERNE",
    "TASTEN",
    "NESTER",
    "TESTEN",
    "ERNST",
    "TESTSTART",
    "WASSERSTRASSE",
    "WASSERSTRASSEN",
  ]),
};

export function preview() {
  document.title = "Astrein – Proberunde";
  element("#resume").before("Diese Proberunde hat eine kleine Wortliste. ");
  const game = new URLSearchParams(location.search).has("daily")
    ? openDaily(testEdition, nativePromptOpen)
    : undefined;
  const round = game?.round ?? new Round(fixedPuzzle);
  if (!game && new URLSearchParams(location.search).has("spielzettel")) {
    const button = element("#share-finish");
    button.hidden = false;
    button.onclick = async () => {
      const { file, alt } = await printSpielzettel({
        v: 1,
        date: "2026-03-30",
        letters: [...fixedPuzzle.letters].sort().join(""),
        center: fixedPuzzle.center,
        answers: round.answers.map(({ word }) => word),
        details: null,
      });
      const preview = document.createElement("dialog");
      const image = new Image();
      image.src = URL.createObjectURL(file);
      image.alt = alt;
      image.style.cssText = "display:block;max-width:80vw;max-height:75dvh";
      const back = document.createElement("button");
      back.textContent = "Zurück";
      back.onclick = () => preview.close();
      preview.onclose = () => {
        URL.revokeObjectURL(image.src);
        preview.remove();
      };
      preview.append(image, back);
      document.body.append(preview);
      preview.showModal();
    };
  }
  return {
    game,
    round,
    share: showShare,
  };
}
