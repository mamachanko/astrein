import type { SpellingEvidence } from "./linguistic.ts";

export function coverage(entries: Iterable<SpellingEvidence>) {
  let denominator = 0;
  let analysed = 0;
  let missing = 0;
  let multipleReadings = 0;
  let multipleHeadwords = 0;
  let missingHeadword = 0;
  let unresolvedReading = 0;
  let morphology = 0;
  let wiktionary = 0;
  let both = 0;
  for (const entry of entries) {
    denominator++;
    if (entry.analysed) analysed++;
    if (!entry.readings.length) missing++;
    if (entry.uncertainty.includes("multipleReadings")) multipleReadings++;
    if (entry.uncertainty.includes("multipleHeadwords")) multipleHeadwords++;
    if (entry.uncertainty.includes("missingHeadword")) missingHeadword++;
    if (entry.uncertainty.includes("unresolvedReading")) unresolvedReading++;
    const generated = entry.readings.some((r) => r.source === "morphology");
    const dictionary = entry.readings.some((r) => r.source === "wiktionary");
    if (generated) morphology++;
    if (dictionary) wiktionary++;
    if (generated && dictionary) both++;
  }
  function rate(count: number) {
    return {
      count,
      percent: denominator
        ? Number(((100 * count) / denominator).toFixed(2))
        : null,
    };
  }
  return {
    denominator,
    partition: {
      analysed: rate(analysed),
      unresolvedOnly: rate(denominator - analysed - missing),
      missing: rate(missing),
    },
    overlapping: {
      multipleReadings: rate(multipleReadings),
      multipleHeadwords: rate(multipleHeadwords),
      missingHeadword: rate(missingHeadword),
      unresolvedReading: rate(unresolvedReading),
      morphology: rate(morphology),
      wiktionary: rate(wiktionary),
      bothDictionaries: rate(both),
    },
  };
}
