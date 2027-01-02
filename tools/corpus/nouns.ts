import { corpusSpelling } from "../../rules/spelling.ts";
import type { Reading } from "./linguistic.ts";
import { decideReadings } from "./policy.ts";

export type NounFamily = {
  head: string;
  plural: string;
  generated: Reading;
  otherWiktionaryEvidence: boolean;
};

function noun(reading: Reading, ...tags: string[]) {
  return (
    reading.partOfSpeech === "noun" &&
    tags.every((tag) => reading.features.includes(tag))
  );
}

export function nounFamilies() {
  const originals = new Map<string, string | null>();
  const lists = new Map([
    ["enz", new Set<string>()],
    ["letterpress", new Set<string>()],
  ]);

  function observe(word: string | undefined, form: string, source: string) {
    if (!word) return;
    const original = form.normalize("NFC");
    if (originals.has(word) && originals.get(word) !== original)
      originals.set(word, null);
    else originals.set(word, original);
    if (/^[A-ZÄÖÜ][a-zäöüß]+$/.test(original)) lists.get(source)?.add(original);
  }

  function attested(...forms: string[]) {
    return (
      forms.every((form) => {
        const word = corpusSpelling(form);
        return word && originals.get(word) === form;
      }) &&
      [...lists.values()].some((list) => forms.every((form) => list.has(form)))
    );
  }

  const singulars = new Set<string>();
  const plurals = new Map<string, Set<string>>();

  function record(readings: Reading[]) {
    if (
      !readings.some((r) => noun(r, "nominative")) ||
      decideReadings({ readings }).inclusive.status === "excluded"
    )
      return;
    for (const reading of readings) {
      const { headword, surface } = reading;
      if (!headword || !noun(reading, "nominative")) continue;
      if (headword === surface && reading.features.includes("singular"))
        singulars.add(headword);
      if (headword !== surface && reading.features.includes("plural")) {
        const forms = plurals.get(headword) ?? new Set<string>();
        forms.add(surface);
        plurals.set(headword, forms);
      }
    }
  }

  function match(readings: Reading[]): NounFamily | undefined {
    for (const generated of readings) {
      const { headword: plural, surface } = generated;
      if (
        generated.kind !== "generated" ||
        !plural ||
        surface !== `${plural}n` ||
        !noun(generated, "nominative", "plural", "weak", "noGender")
      )
        continue;
      for (const reading of readings) {
        const head = reading.headword;
        if (
          head &&
          head !== surface &&
          reading.surface === surface &&
          noun(reading, "dative", "plural") &&
          singulars.has(head) &&
          plurals.get(head)?.has(plural) &&
          attested(head, plural, surface)
        )
          return {
            head,
            plural,
            generated,
            otherWiktionaryEvidence: otherWiktionaryEvidence(
              readings,
              head,
              surface,
            ),
          };
      }
    }
  }
  return { observe, record, match };
}

function otherWiktionaryEvidence(
  readings: Reading[],
  head: string,
  surface: string,
) {
  return readings.some(
    (r) =>
      r.source === "wiktionary" &&
      (r.surface !== surface ||
        r.headword !== head ||
        !noun(r, "dative", "plural") ||
        r.features.some((tag) =>
          ["singular", "nominative", "accusative", "genitive"].includes(tag),
        )),
  );
}
