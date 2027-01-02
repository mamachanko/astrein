import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { inferredAdjectives } from "./adjectives.ts";
import { familySources } from "./family-sources.ts";
import { distinctions, hasGrammar } from "./grammar.ts";
import { nounFamilies, type NounFamily } from "./nouns.ts";
import { policy } from "./policy.ts";
import {
  CorpusInputError,
  type ResolvedCorpus,
  resolveCorpus,
  verify,
} from "./resolve.ts";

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
    schema: 2,
    corpusSha256: corpus.inputs.corpusSha256,
    morphologyZipSha256,
    morphologySha256,
    wiktionarySha256,
  };
}

export type Reading = {
  source: "morphology" | "wiktionary";
  pages?: string[];
  kind:
    | "generated"
    | "lexical"
    | "inflection"
    | "paradigm"
    | "variant"
    | "counterpart";
  surface: string;
  headword: string | null;
  partOfSpeech: string;
  features: string[];
};

function interpretation({ headword, partOfSpeech, features }: Reading) {
  return JSON.stringify([
    headword,
    partOfSpeech,
    features.filter((tag) => distinctions.has(tag)),
  ]);
}

function informative({ partOfSpeech, kind, features, headword }: Reading) {
  if (partOfSpeech === "unknown") return false;
  if (kind === "counterpart") return headword !== null;
  if (kind === "inflection" || kind === "variant") return hasGrammar(features);
  return true;
}

function describe(
  spelling: string,
  readings: Reading[],
  corpus: ResolvedCorpus,
  inferredAdjective: string | undefined,
  nounFamily: NounFamily | undefined,
) {
  // A counterpart link names a related entry, not an inflection of its
  // source article. Only independent evidence can establish its headword.
  for (const link of readings) {
    if (link.kind !== "counterpart") continue;
    if (
      readings.some(
        (r) =>
          (r.kind === "lexical" || r.kind === "generated") &&
          r.partOfSpeech === link.partOfSpeech &&
          r.headword === link.surface,
      )
    )
      link.headword = link.surface;
  }
  const headwords = [
    ...new Set(readings.flatMap((r) => (r.headword ? [r.headword] : []))),
  ].sort();
  const uncertainty = [];
  if (!readings.length) uncertainty.push("missingEvidence");
  if (!readings.every(informative)) uncertainty.push("unresolvedReading");
  const analyses = readings.filter((r) => r.kind !== "counterpart");
  if (new Set(analyses.map(interpretation)).size > 1)
    uncertainty.push("multipleReadings");
  if (headwords.length > 1) uncertainty.push("multipleHeadwords");
  if (!headwords.length || readings.some((r) => !r.headword))
    uncertainty.push("missingHeadword");
  return {
    spelling,
    inferredAdjective,
    nounFamily,
    readings,
    headwords,
    uncertainty,
    analysed: readings.some(informative),
    common: corpus.eligibility.common.has(spelling),
    veryCommonShort: corpus.eligibility.veryCommonShort.has(spelling),
  };
}

export type SpellingEvidence = ReturnType<typeof describe>;

export function resolveAnalysis(
  path: string,
  onForm?: Parameters<typeof resolveCorpus>[0],
) {
  const sources = familySources();
  const nouns = nounFamilies(sources);
  const corpus = resolveCorpus((word, form, source) => {
    sources.observe(word, form, source);
    onForm?.(word, form, source);
  });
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
    function* rows() {
      let offset = start + 1;
      for (const spelling of corpus.spellings) {
        const end = data.indexOf(10, offset);
        const [word, readings]: [string, Reading[]] = JSON.parse(
          data.toString("utf8", offset, end),
        );
        if (word !== spelling)
          throw new CorpusInputError("Cannot verify linguistic evidence.");
        offset = end + 1;
        yield { spelling, readings };
      }
    }
    // The singular can sort on either side of a plural with a vowel change.
    const missing = new Set<string>();
    for (const { spelling, readings } of rows()) {
      if (!readings.length) missing.add(spelling);
      else nouns.recordSingulars(readings);
    }
    const inferred = inferredAdjectives(sources, missing);
    function* entries() {
      for (const { spelling, readings } of rows()) {
        const entry = describe(
          spelling,
          readings,
          corpus,
          inferred.get(spelling),
          nouns.match(readings),
        );
        const decisions = policy(entry);
        // A plural sorts before itself plus N. Only surviving nominatives
        // can support an inference about that longer spelling.
        if (decisions.inclusive.status === "accepted")
          nouns.recordPlurals(readings);
        yield { entry, decisions };
      }
    }
    return { corpus, identity: { ...identity, evidenceSha256 }, entries };
  });
}
