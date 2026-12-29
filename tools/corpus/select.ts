import { writeFileSync } from "node:fs";
import { isIsogram } from "../../rules/round.ts";
import { evidence } from "./linguistic.ts";
import { encodeSelection } from "./masks.ts";
import { hasSupportedReading, policy } from "./policy.ts";
import { CorpusInputError, resolveCorpus } from "./resolve.ts";

function prepare(path: string) {
  const corpus = resolveCorpus();
  const spellings = new Set<string>();
  const supportedIsogramSets = new Set<string>();
  for (const entry of evidence(corpus, path).entries()) {
    const { inclusive } = policy(entry);
    if (inclusive.status === "excluded") continue;
    const word = entry.spelling;
    spellings.add(word);
    if (isIsogram(word) && hasSupportedReading(inclusive))
      supportedIsogramSets.add([...word].sort().join(""));
  }
  const bytes = encodeSelection(corpus.spellings, {
    spellings,
    supportedIsogramSets,
  });
  writeFileSync("corpus/selection.bin", bytes);
}

try {
  prepare(process.argv[2]);
} catch (error) {
  console.error(
    error instanceof CorpusInputError
      ? error.message
      : "Cannot prepare corpus selection.",
  );
  process.exitCode = 1;
}
