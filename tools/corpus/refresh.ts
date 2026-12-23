import { hash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { corpusSpelling } from "../../rules/spelling.ts";

type Credits = Record<string, string[]>;

function reportDifference(sign: "+" | "-", from: Credits, other: Credits) {
  for (const word of Object.keys(from)) {
    if (!Object.hasOwn(other, word)) console.log(`${sign} ${word}`);
  }
}

const sha256: Record<string, string> = {};
const credits: Credits = {};
for (const source of ["additions.txt", "example.txt"]) {
  const input = readFileSync(`corpus/${source}`);
  sha256[source] = hash("sha256", input);
  for (const line of input.toString("utf8").split(/\r?\n/)) {
    const word = corpusSpelling(line);
    if (!word) continue;
    credits[word] ??= [];
    if (!credits[word].includes(source)) credits[word].push(source);
  }
}

const words = Object.fromEntries(
  Object.keys(credits)
    .sort()
    .map((word) => [word, credits[word]]),
);
const output = "corpus/generated.json";
const previous = existsSync(output) ? readFileSync(output, "utf8") : "";
const generated = `${JSON.stringify({ sha256, words }, null, 2)}\n`;
const { values } = parseArgs({ options: { check: { type: "boolean" } } });
if (values.check) {
  if (generated !== previous) {
    console.error(
      `${output} is stale. Review the input checksums and spellings with npm run corpus:refresh.`,
    );
    process.exitCode = 1;
  }
} else {
  const oldWords = previous ? JSON.parse(previous).words : {};
  reportDifference("+", words, oldWords);
  reportDifference("-", oldWords, words);
  writeFileSync(output, generated);
}
