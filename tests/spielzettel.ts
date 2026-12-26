import type { Spielzettel } from "../rules/spielzettel.ts";

export const sampleSpielzettel = {
  v: 1,
  date: "2026-03-30",
  letters: "AENRSTW",
  center: "S",
  answers: [
    "WASSER",
    "STERNWARTE",
    "STRASSEN",
    "TASSEN",
    "WESEN",
    "WESTEN",
    "STERNE",
    "TASTEN",
    "NESTER",
    "TESTEN",
    "ERNST",
    "WARTENS",
  ],
  details: { minutes: 7, events: "MAMARADAMARAMAMADARADAMA" },
} as const satisfies Spielzettel;

export const comparisonSpielzettel = {
  ...sampleSpielzettel,
  v: 2,
  optimal: [
    "STRASSENRENNEN",
    "WASSERSTRASSE",
    "RASTSTAETTEN",
    "WESTERNSTARS",
    "WARNEST",
    "WARTENS",
    "ENTERTASTE",
  ],
} as const satisfies Spielzettel;

const olderOptimal = [
  "WASSERSTRASSE",
  "RASTSTAETTEN",
  "WESTERNSTARS",
  "WARNEST",
  "WARTENS",
  "ENTERTASTE",
  "STERNWARTE",
  "STRESSTEST",
];

export const olderDictionarySpielzettel = {
  ...sampleSpielzettel,
  v: 2,
  answers: olderOptimal.toReversed(),
  optimal: olderOptimal,
  details: null,
} as const satisfies Spielzettel;
