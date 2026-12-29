import { writeFileSync } from "node:fs";
import { isIsogram } from "../../rules/round.ts";
import { evidence } from "./linguistic.ts";
import { hasSupportedReading, policy } from "./policy.ts";
import { CorpusInputError, resolveCorpus } from "./resolve.ts";
import { isogramSets } from "./selection.ts";

function mask(values: ReadonlySet<string>, selected: ReadonlySet<string>) {
  const bits = Buffer.alloc(Math.ceil(values.size / 8));
  let i = 0;
  for (const value of values) {
    if (selected.has(value)) bits[i >> 3] |= 1 << (i % 8);
    i++;
  }
  return bits;
}

function prepare(path: string) {
  const corpus = resolveCorpus();
  const spellings = new Set<string>();
  const supported = new Set<string>();
  for (const entry of evidence(corpus, path).entries()) {
    const { inclusive } = policy(entry);
    if (inclusive.status === "excluded") continue;
    const word = entry.spelling;
    spellings.add(word);
    if (isIsogram(word) && hasSupportedReading(inclusive))
      supported.add([...word].sort().join(""));
  }
  const bytes = Buffer.concat([
    mask(corpus.spellings, spellings),
    mask(isogramSets(spellings), supported),
  ]);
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
