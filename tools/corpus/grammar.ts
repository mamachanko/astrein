const commonCases = ["nominative", "accusative", "genitive", "dative"];
export const grammaticalCases = new Set([
  ...commonCases,
  "vocative",
  "ablative",
]);

export const distinctions = new Set([
  ...commonCases,
  "singular",
  "plural",
  "infinitive",
  "present-participle",
  "past-participle",
  "imperative",
  "subjunctive",
  "subjunctive-i",
  "subjunctive-ii",
  "indicative",
  "first-person",
  "second-person",
  "third-person",
  "present",
  "past",
  "positive",
  "comparative",
  "superlative",
  "am-superlative",
]);

const grammaticalTags = new Set([
  ...distinctions,
  "perfect",
  "participle",
  "active",
  "passive",
  "weak",
  "strong",
  "mixed",
  "attributive",
  "predicative",
  "adverbial",
  ...grammaticalCases,
  "roman-numeral",
]);

export function hasGrammar(features: string[]) {
  return features.some((tag) => grammaticalTags.has(tag));
}
