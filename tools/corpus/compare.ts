import { hash } from "node:crypto";
import { eligiblePairs } from "../../rules/daily.ts";
import { minimumWordLength, targetScore } from "../../rules/round.ts";
import { CorpusInputError, resolveCorpus } from "./resolve.ts";

export function compareCorpus() {
  const { inputs, spellings, eligibility } = resolveCorpus();
  const pool = eligiblePairs(spellings, eligibility);
  return {
    inputs,
    settings: { targetScore, minimumWordLength, ...eligibility.settings },
    membership: {
      spellingsSha256: hash("sha256", JSON.stringify([...spellings].sort())),
      eligiblePairsSha256: hash("sha256", JSON.stringify(pool)),
    },
    baseline: {
      spellings: spellings.size,
      eligibleLetterSets: new Set(pool.map(({ letters }) => letters)).size,
      eligiblePairs: pool.length,
    },
  };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(compareCorpus(), null, 2));
  } catch (error) {
    // Parser and filesystem errors can contain private excerpts or paths.
    console.error(
      error instanceof CorpusInputError
        ? error.message
        : "Corpus comparison failed.",
    );
    process.exitCode = 1;
  }
}
