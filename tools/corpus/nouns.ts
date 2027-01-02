import type { FamilySources } from "./family-sources.ts";
import { grammaticalCases } from "./grammar.ts";
import type { Reading } from "./linguistic.ts";
import { acceptedNominatives } from "./policy.ts";

type Protection = {
  head?: string;
  plural: string;
  reason: string;
};

export type NounFamily =
  | Protection
  | {
      head: string;
      plural: string;
      generated: Reading;
      otherWiktionaryEvidence: boolean;
    };

function nounSpelling(reading: Reading) {
  return {
    headword: reading.headword?.normalize("NFC"),
    surface: reading.surface.normalize("NFC"),
  };
}

function noun(reading: Reading, ...tags: string[]) {
  return (
    reading.partOfSpeech === "noun" &&
    tags.every((tag) => reading.features.includes(tag))
  );
}

export function nounFamilies({ lists, spellingProblem }: FamilySources) {
  const singulars = new Set<string>();
  const plurals = new Map<string, Set<string>>();

  function recordSingulars(readings: Reading[]) {
    for (const reading of acceptedNominatives(readings, "singular")) {
      const { headword, surface } = nounSpelling(reading);
      if (headword === surface) singulars.add(headword);
    }
  }

  function recordPlurals(readings: Reading[]) {
    for (const reading of acceptedNominatives(readings, "plural")) {
      const { headword, surface } = nounSpelling(reading);
      if (headword && headword !== surface) {
        const forms = plurals.get(headword) ?? new Set<string>();
        forms.add(surface);
        plurals.set(headword, forms);
      }
    }
  }

  function obstacle(head: string, plural: string, surface: string) {
    const forms = [head, plural, surface];
    for (const form of forms) {
      const problem = spellingProblem(form);
      if (problem) return problem;
      if (!/^[A-ZÄÖÜ][a-zäöüß]+$/.test(form)) return "uncapitalizedNoun";
    }
    if (!lists.some((list) => forms.every((form) => list.has(form))))
      return "splitSources";
    if (!singulars.has(head)) return "missingNominativeSingular";
    if (!plurals.get(head)?.has(plural)) return "missingNominativePlural";
  }

  function match(readings: Reading[]): NounFamily | undefined {
    let protection: Protection | undefined;
    for (const generated of readings) {
      if (
        generated.kind !== "generated" ||
        !noun(generated, "nominative", "plural", "weak", "noGender")
      )
        continue;
      const { headword: plural, surface } = nounSpelling(generated);
      if (!plural || surface !== `${plural}n`) continue;
      const heads = new Set<string>();
      for (const reading of readings) {
        const { headword: head, surface: dative } = nounSpelling(reading);
        if (
          !head ||
          head === surface ||
          dative !== surface ||
          !noun(reading, "dative", "plural")
        )
          continue;
        const reason = obstacle(head, plural, surface);
        if (reason) protection ??= { head, plural, reason };
        else heads.add(head);
      }
      if (heads.size > 1) return { plural, reason: "ambiguousHeadword" };
      const [head] = heads;
      if (head)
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
      protection ??= { plural, reason: "missingDativePlural" };
    }
    return protection;
  }
  return { recordSingulars, recordPlurals, match };
}

function otherWiktionaryEvidence(
  readings: Reading[],
  head: string,
  surface: string,
) {
  return readings.some((reading) => {
    if (reading.source !== "wiktionary") return false;
    const form = nounSpelling(reading);
    return (
      form.surface !== surface ||
      form.headword !== head ||
      !noun(reading, "dative", "plural") ||
      reading.features.some(
        (tag) =>
          tag === "singular" || (grammaticalCases.has(tag) && tag !== "dative"),
      )
    );
  });
}
