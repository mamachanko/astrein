import { Round } from "../../rules/round.ts";
import { openDaily } from "./daily-game.ts";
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
  return {
    game,
    round,
    share: showShare,
  };
}
