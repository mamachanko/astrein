// Fixed fingerprints from the independent Python encoder in
// research/decoder/exercise.py at 3b23dbff. See tests/daily-examples.ts
// for the boards and solution lists for these dates.
export const block = "⠁⠂⠁⠁⠁⠁⠁\n⠁⠁⠁⠁⠁⠁⠁\n⠁⠁⠁⡉⠉⣶⡿";
export const expected = {
  puzzleDate: "2026-03-30",
  edition: 1,
  letters: "AENRSTW",
  center: "S",
  score: 80,
  wordCount: 12,
  isogramCount: 1,
  answers: [
    { word: "WASSER", points: 6, isogram: false },
    { word: "STERNWARTE", points: 10, isogram: false },
    { word: "STRASSEN", points: 8, isogram: false },
    { word: "TASSEN", points: 6, isogram: false },
    { word: "WESEN", points: 5, isogram: false },
    { word: "WESTEN", points: 6, isogram: false },
    { word: "STERNE", points: 6, isogram: false },
    { word: "TASTEN", points: 6, isogram: false },
    { word: "NESTER", points: 6, isogram: false },
    { word: "TESTEN", points: 6, isogram: false },
    { word: "ERNST", points: 5, isogram: false },
    { word: "WARTENS", points: 10, isogram: true },
  ],
  warnings: [],
};

export const share = `https://astrein.maxbrauer.com
30.03.2026
80P · 12W · 1I
🐾

${block}`;
