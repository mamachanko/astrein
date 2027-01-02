import { writeFileSync } from "node:fs";
import { isIsogram } from "../../rules/round.ts";
import { resolveAnalysis } from "./linguistic.ts";
import { encodeSelection } from "./masks.ts";
import { hasSupportedReading } from "./policy.ts";
import { CorpusInputError } from "./resolve.ts";

function prepare(path: string) {
  const { corpus, entries } = resolveAnalysis(path);
  const spellings = new Set<string>();
  const supportedIsogramSets = new Set<string>();
  for (const { entry, decisions } of entries()) {
    const { inclusive } = decisions;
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
