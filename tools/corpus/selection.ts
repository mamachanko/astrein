import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { type Board, eligiblePairs } from "../../rules/daily.ts";
import {
  isIsogram,
  minimumWordLength,
  targetScore,
} from "../../rules/round.ts";
import { selectionCredits, selectionNotices } from "./notices.ts";
import {
  CorpusInputError,
  type ResolvedCorpus,
  resolveCorpus,
} from "./resolve.ts";

export function isogramSets(spellings: ReadonlySet<string>) {
  const keys = new Set<string>();
  for (const word of spellings)
    if (isIsogram(word)) keys.add([...word].sort().join(""));
  return keys;
}

function digest(value: unknown) {
  return hash("sha256", JSON.stringify(value));
}

export function selectionReview(
  corpus: ResolvedCorpus,
  spellings: ReadonlySet<string>,
  supported: ReadonlySet<string>,
  pairs: readonly Board[],
) {
  return {
    ...corpus.inputs,
    selectionNoticesSha256: hash("sha256", selectionNotices),
    linguisticSha256: digest(
      JSON.parse(readFileSync("corpus/linguistic.json", "utf8")),
    ),
    policySha256: digest(
      ["linguistic.ts", "policy.ts"].map((file) =>
        readFileSync(new URL(file, import.meta.url), "utf8").replaceAll(
          "\r\n",
          "\n",
        ),
      ),
    ),
    settings: {
      targetScore,
      minimumWordLength,
      ...corpus.eligibility.settings,
    },
    spellingsSha256: digest([...spellings].sort()),
    supportedSetsSha256: digest([...supported].sort()),
    eligiblePairsSha256: digest(pairs),
  };
}

function selected(values: ReadonlySet<string>, bits: Buffer) {
  if (
    bits.length !== Math.ceil(values.size / 8) ||
    (values.size % 8 && bits[bits.length - 1] >> (values.size % 8))
  )
    throw new Error();
  const result = new Set<string>();
  let i = 0;
  for (const value of values) {
    if (bits[i >> 3] & (1 << (i % 8))) result.add(value);
    i++;
  }
  return result;
}

export function resolveRelease() {
  try {
    const corpus = resolveCorpus();
    const review = JSON.parse(readFileSync("corpus/selection.json", "utf8"));
    const bytes = readFileSync("corpus/selection.bin");
    const start = Math.ceil(corpus.spellings.size / 8);
    const spellings = selected(corpus.spellings, bytes.subarray(0, start));
    const supportedIsogramSets = selected(
      isogramSets(spellings),
      bytes.subarray(start),
    );
    const pairs = eligiblePairs(
      spellings,
      corpus.eligibility,
      supportedIsogramSets,
    );
    if (
      !isDeepStrictEqual(
        review,
        selectionReview(corpus, spellings, supportedIsogramSets, pairs),
      )
    )
      throw new Error();
    return {
      eligibility: corpus.eligibility,
      spellings,
      supportedIsogramSets,
      credits: { ...corpus.credits, ...selectionCredits },
      notices: corpus.notices + selectionNotices,
    };
  } catch (error) {
    // File and parser errors can carry private paths, spellings or boards.
    throw new CorpusInputError(
      error instanceof CorpusInputError
        ? error.message
        : "Cannot verify corpus selection.",
    );
  }
}
