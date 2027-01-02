import { hash } from "node:crypto";
import { parseArgs } from "node:util";
import { eligiblePairs } from "../../rules/daily.ts";
import { minimumWordLength, targetScore } from "../../rules/round.ts";
import { corpusSpelling } from "../../rules/spelling.ts";
import { families } from "./families.ts";
import { finishes } from "./finishes.ts";
import { resolveAnalysis } from "./linguistic.ts";
import { policy } from "./policy.ts";
import { poolTotals, puzzleStudy, supply } from "./puzzles.ts";
import { CorpusInputError, resolveCorpus } from "./resolve.ts";
import { selectionReview } from "./selection.ts";
import { vocabulary } from "./vocabulary.ts";

export function compareCorpus(path?: string, lookup?: string) {
  const wanted = lookup === undefined ? undefined : corpusSpelling(lookup);
  const forms: { form: string; source: string }[] = [];
  const linguistic =
    path === undefined
      ? undefined
      : resolveAnalysis(path, (word, form, source) => {
          if (wanted && word === wanted) forms.push({ source, form });
        });
  const corpus = linguistic?.corpus ?? resolveCorpus();
  const { inputs, spellings, eligibility } = corpus;
  if (lookup !== undefined) {
    if (!linguistic || !wanted || !spellings.has(wanted))
      throw new CorpusInputError(
        "Lookup requires evidence and one known spelling.",
      );
    for (const entry of linguistic.entries())
      if (entry.spelling === wanted)
        return {
          inputs,
          linguistic: linguistic.identity,
          lookup: { ...entry, forms, ...policy(entry) },
        };
  }
  const pool = eligiblePairs(spellings, eligibility);
  function measure() {
    if (!linguistic) return;
    const study = puzzleStudy(pool, eligibility);
    const summary = vocabulary(linguistic.entries(), study.add);
    const puzzles = study.finish();
    return {
      linguistic: linguistic.identity,
      inclusiveSelection: selectionReview(corpus, {
        spellings: puzzles.inclusive.spellings,
        supportedIsogramSets: puzzles.supported,
        pairs: puzzles.inclusive.pairs,
      }),
      ...summary,
      puzzles: supply(puzzles),
      finishes: finishes(puzzles),
      families: families(puzzles),
    };
  }
  return {
    inputs,
    ...measure(),
    settings: { targetScore, minimumWordLength, ...eligibility.settings },
    membership: {
      spellingsSha256: hash("sha256", JSON.stringify([...spellings].sort())),
      eligiblePairsSha256: hash("sha256", JSON.stringify(pool)),
    },
    baseline: {
      spellings: spellings.size,
      ...poolTotals(pool),
    },
  };
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({
      options: {
        evidence: { type: "string" },
        lookup: { type: "string", multiple: true },
      },
    });
    if (values.lookup && values.lookup.length !== 1)
      throw new CorpusInputError("Lookup requires one known spelling.");
    console.log(
      JSON.stringify(
        compareCorpus(values.evidence, values.lookup?.[0]),
        null,
        2,
      ),
    );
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
