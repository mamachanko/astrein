import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { CorpusInputError, type ResolvedCorpus, verify } from "./resolve.ts";

function pins(): {
  morphologyZipSha256: string;
  morphologySha256: string;
  wiktionarySha256: string;
  evidenceSha256: string;
} {
  return JSON.parse(readFileSync("corpus/linguistic.json", "utf8"));
}

export function evidenceHeader(corpus: ResolvedCorpus, manifest = pins()) {
  const { morphologyZipSha256, morphologySha256, wiktionarySha256 } = manifest;
  return {
    schema: 1,
    corpusSha256: corpus.inputs.corpusSha256,
    morphologyZipSha256,
    morphologySha256,
    wiktionarySha256,
  };
}

export type Reading = {
  source: "morphology" | "wiktionary";
  pages?: string[];
  kind: "generated" | "lexical" | "inflection" | "paradigm" | "variant";
  surface: string;
  headword: string | null;
  partOfSpeech: string;
  features: string[];
};

const distinctions = new Set([
  "nominative",
  "accusative",
  "genitive",
  "dative",
  "singular",
  "plural",
  "infinitive",
  "present-participle",
  "past-participle",
  "imperative",
  "subjunctive",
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

function interpretation({ headword, partOfSpeech, features }: Reading) {
  return JSON.stringify([
    headword,
    partOfSpeech,
    features.filter((tag) => distinctions.has(tag)),
  ]);
}

function informative(reading: Reading) {
  return (
    reading.partOfSpeech !== "unknown" &&
    reading.kind !== "variant" &&
    (reading.kind !== "inflection" ||
      reading.features.some((tag) => tag !== "form-of"))
  );
}

function describe(
  spelling: string,
  readings: Reading[],
  corpus: ResolvedCorpus,
) {
  const headwords = [
    ...new Set(readings.flatMap((r) => (r.headword ? [r.headword] : []))),
  ].sort();
  const uncertainty = [];
  if (!readings.length) uncertainty.push("missingEvidence");
  if (!readings.every(informative)) uncertainty.push("unresolvedReading");
  if (new Set(readings.map(interpretation)).size > 1)
    uncertainty.push("multipleReadings");
  if (headwords.length > 1) uncertainty.push("multipleHeadwords");
  if (!headwords.length || readings.some((r) => !r.headword))
    uncertainty.push("missingHeadword");
  return {
    spelling,
    readings,
    headwords,
    uncertainty,
    analysed: readings.some(informative),
    common: corpus.eligibility.common.has(spelling),
    veryCommonShort: corpus.eligibility.veryCommonShort.has(spelling),
  };
}

export type SpellingEvidence = ReturnType<typeof describe>;

export function evidence(corpus: ResolvedCorpus, path: string) {
  return verify("linguistic evidence", () => {
    const data = gunzipSync(readFileSync(path));
    const manifest = pins();
    const { evidenceSha256 } = manifest;
    const identity = evidenceHeader(corpus, manifest);
    const start = data.indexOf(10);
    if (
      hash("sha256", data) !== evidenceSha256 ||
      data.toString("utf8", 0, start) !== JSON.stringify(identity)
    )
      throw new Error();
    function* entries() {
      let offset = start + 1;
      for (const spelling of corpus.spellings) {
        const end = data.indexOf(10, offset);
        const [word, readings]: [string, Reading[]] = JSON.parse(
          data.toString("utf8", offset, end),
        );
        if (word !== spelling)
          throw new CorpusInputError("Cannot verify linguistic evidence.");
        offset = end + 1;
        yield describe(spelling, readings, corpus);
      }
    }
    return { identity: { ...identity, evidenceSha256 }, entries };
  });
}
