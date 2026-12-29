import { hash } from "node:crypto";
import { parseArgs } from "node:util";
import { eligiblePairs } from "../../rules/daily.ts";
import { minimumWordLength, targetScore } from "../../rules/round.ts";
import { corpusSpelling } from "../../rules/spelling.ts";
import { evidence } from "./linguistic.ts";
import { policy } from "./policy.ts";
import { CorpusInputError, resolveCorpus } from "./resolve.ts";
import { vocabulary } from "./vocabulary.ts";

export function compareCorpus(path?: string, lookup?: string) {
  const wanted = lookup === undefined ? undefined : corpusSpelling(lookup);
  const forms: { form: string; source: string }[] = [];
  const corpus = resolveCorpus(
    wanted
      ? (word, form, source) => {
          if (word === wanted) forms.push({ source, form });
        }
      : undefined,
  );
  const { inputs, spellings, eligibility } = corpus;
  const linguistic = path === undefined ? undefined : evidence(corpus, path);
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
  return {
    inputs,
    ...(linguistic && {
      linguistic: linguistic.identity,
      ...vocabulary(linguistic.entries()),
    }),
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
