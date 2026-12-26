// Fixed expectations for the local preview, checked independently with integer arithmetic.
// Its pool, in order, is AEHMRST/H, AENRSTW/E, AENRSTW/S.
const hamster = [
  "HAERTER",
  "HAERTET",
  "HAMMER",
  "HAMSTER",
  "HART",
  "HARTER",
  "HASE",
  "HASTE",
  "HATTE",
  "HATTEST",
  "HERR",
  "MATHE",
  "MEHR",
  "RAHM",
  "THEATER",
  "THEMA",
  "THESE",
];
const wartens = [
  "ERNST",
  "NESTER",
  "STERNE",
  "STERNWARTE",
  "STRASSEN",
  "TASSEN",
  "TASTEN",
  "TESTEN",
  "WARTENS",
  "WASSER",
  "WESEN",
  "WESTEN",
];

export const wartensOptimal = [
  "WARTENS",
  "STERNWARTE",
  "STRASSEN",
  "NESTER",
  "STERNE",
  "TASSEN",
  "TASTEN",
  "TESTEN",
  "WASSER",
  "WESTEN",
  "ERNST",
  "WESEN",
];

export const dailyExamples = [
  {
    instant: "2026-03-28T23:00:00Z",
    date: "2026-03-29",
    letters: "AENRSTW",
    center: "E",
    solutions: wartens.toSpliced(10, 0, "WERT"),
    points: 81,
  },
  {
    instant: "2026-04-09T22:00:00Z",
    date: "2026-04-10",
    letters: "AENRSTW",
    center: "S",
    solutions: wartens,
    points: 80,
  },
  {
    instant: "2026-10-25T23:00:00Z",
    date: "2026-10-26",
    letters: "AEHMRST",
    center: "H",
    solutions: hamster,
    points: 80,
  },
];

export function exampleGame({
  letters,
  center,
  solutions,
}: (typeof dailyExamples)[number]) {
  return {
    corpus: solutions,
    pool: [{ letters, center }],
    sources: {
      example: {
        name: `Liste ${center}`,
        url: `https://example.org/${center}`,
        notice: `Lizenz ${center}`,
      },
    },
    notices: `Hinweise ${center}`,
  };
}
