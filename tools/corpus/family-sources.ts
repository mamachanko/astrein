import { corpusSpelling } from "../../rules/spelling.ts";

export function familySources() {
  const sources = new Map([
    ["enz", new Set<string>()],
    ["letterpress", new Set<string>()],
  ]);
  const originals = new Map<string, string | null>();
  const thesaurus = new Set<string>();

  function observe(word: string | undefined, form: string, source: string) {
    const original = form.normalize("NFC");
    // Lowercase comparison forms can protect adjectives outside the game.
    if (word || /^[a-zäöüß]+$/.test(original))
      sources.get(source)?.add(original);
    if (!word) return;
    if (source === "openthesaurus") thesaurus.add(word);
    const previous = originals.get(word);
    originals.set(
      word,
      previous === undefined || previous === original ? original : null,
    );
  }

  function spellingProblem(form: string) {
    const word = corpusSpelling(form);
    const original = word && originals.get(word);
    if (original === undefined) return "incompleteFamily";
    if (original === null) return "ambiguousSpelling";
    if (original !== form) return "mismatchedSpelling";
  }

  return { observe, lists: [...sources.values()], thesaurus, spellingProblem };
}

export type FamilySources = ReturnType<typeof familySources>;
