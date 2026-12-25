import { readFileSync } from "node:fs";
import { corpusSpelling } from "../../rules/spelling.ts";

const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
const frequencies: Record<string, number> = JSON.parse(readFileSync(0, "utf8"));
const highest: Record<string, number> = {};
for (const [form, perMillion] of Object.entries(frequencies)) {
  if (!Number.isFinite(perMillion) || perMillion < 1)
    throw new Error(`Invalid frequency for ${form}`);
  const word = corpusSpelling(form);
  if (word && Object.hasOwn(words, word))
    highest[word] = Math.max(highest[word] ?? 0, perMillion);
}

const spellings = Object.keys(highest).sort();
if (!spellings.length) throw new Error("No common corpus words");
for (const word of spellings) {
  const short = word.length <= 5 && highest[word] >= 10;
  console.log(short ? `+${word}` : word);
}
