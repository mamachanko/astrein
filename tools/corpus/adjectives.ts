import { corpusSpelling } from "../../rules/spelling.ts";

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

export function adjectiveFamilies() {
  const sources = new Map([
    ["enz", new Set<string>()],
    ["letterpress", new Set<string>()],
  ]);
  const originals = new Map<string, string>();
  const ambiguous = new Set<string>();
  const thesaurus = new Set<string>();

  function observe(word: string | undefined, form: string, source: string) {
    const original = form.normalize("NFC");
    // Related forms outside the game's letter limits still protect a family.
    if (/^[a-zäöüß]+$/.test(original)) sources.get(source)?.add(original);
    if (!word) return;
    if (source === "openthesaurus") thesaurus.add(word);
    if (originals.has(word) && originals.get(word) !== original)
      ambiguous.add(word);
    originals.set(word, original);
  }

  function infer(missing: ReadonlySet<string>) {
    const stems = new Set<string>();
    const bases = new Set<string>();
    for (const list of sources.values()) {
      for (const stem of list) {
        if (!endings.every((e) => list.has(stem + e))) continue;
        const base = corpusSpelling(stem);
        if (base) {
          stems.add(stem);
          bases.add(base);
        }
      }
    }

    const lists = [...sources.values()];
    const excluded = new Map<string, string>();
    for (const stem of stems) {
      const variants = endings.map((e) => corpusSpelling(stem + e));
      const family = [corpusSpelling(stem), ...variants];
      if (!family.every((w) => w && missing.has(w) && !ambiguous.has(w)))
        continue;
      if (variants.some((w) => w && (bases.has(w) || thesaurus.has(w))))
        continue;
      if (comparison.some((e) => lists.some((list) => list.has(stem + e))))
        continue;

      for (const ending of reviewed.has(stem) ? endings : ["em"]) {
        const word = corpusSpelling(stem + ending);
        if (word) excluded.set(word, stem);
      }
    }
    return excluded;
  }
  return { observe, infer };
}
