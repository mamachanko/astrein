import { corpusSpelling } from "../../rules/spelling.ts";
import type { FamilySources } from "./family-sources.ts";

const endings = ["e", "em", "en", "er", "es"];
const comparison = [
  "ere",
  "erem",
  "eren",
  "erer",
  "eres",
  "ste",
  "sten",
  "este",
  "esten",
];

// Reviewed together, including the absence of a comparative:
// https://www.verbformen.de/deklination/adjektive/zonar.htm
const reviewed = new Set(["zonar"]);

export function inferredAdjectives(
  { lists, thesaurus, spellingProblem }: FamilySources,
  missing: ReadonlySet<string>,
) {
  const stems = new Set<string>();
  const bases = new Set<string>();
  for (const list of lists) {
    for (const stem of list) {
      if (!/^[a-zäöüß]+$/.test(stem)) continue;
      if (!endings.every((e) => list.has(stem + e))) continue;
      const base = corpusSpelling(stem);
      if (base) {
        stems.add(stem);
        bases.add(base);
      }
    }
  }

  const excluded = new Map<string, string>();
  for (const stem of stems) {
    const forms = endings.map((e) => stem + e);
    const family = [stem, ...forms];
    if (family.some(spellingProblem)) continue;
    const variants = forms.map(corpusSpelling);
    if (![corpusSpelling(stem), ...variants].every((w) => w && missing.has(w)))
      continue;
    if (variants.some((w) => w && (bases.has(w) || thesaurus.has(w)))) continue;
    if (comparison.some((e) => lists.some((list) => list.has(stem + e))))
      continue;

    for (const ending of reviewed.has(stem) ? endings : ["em"]) {
      const word = corpusSpelling(stem + ending);
      if (word) excluded.set(word, stem);
    }
  }
  return excluded;
}
