import { buildPool } from "../../rules/daily.ts";

// Hand-written for the local daily preview only.
const corpus = new Set([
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
  "WERT",
  "HAMSTER",
  "MATHE",
  "THEATER",
  "MEHR",
  "HASE",
  "HERR",
  "HART",
  "RAHM",
  "THESE",
  "THEMA",
  "HATTE",
  "HARTER",
  "HASTE",
  "HAMMER",
  "HAERTER",
  "HAERTET",
  "HATTEST",
]);

export const testData = {
  corpus,
  pool: buildPool(corpus),
};
