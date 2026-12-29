import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { readInputs } from "./inputs.ts";

type Credits = Record<string, string[]>;

function reportDifference(sign: "+" | "-", from: string[], other: Credits) {
  for (const word of from) {
    if (!Object.hasOwn(other, word)) console.log(`${sign} ${word}`);
  }
}

const { words, credits, generated, attribution } = readInputs();
const output = "corpus/generated.json";
const previous = existsSync(output) ? readFileSync(output, "utf8") : "";
const noticeFile = "corpus/CREDITS.txt";
const { values } = parseArgs({ options: { check: { type: "boolean" } } });
if (values.check) {
  if (
    !existsSync(noticeFile) ||
    readFileSync(noticeFile, "utf8") !== attribution
  ) {
    console.error(
      `${noticeFile} is stale. Review the notices with npm run corpus:refresh.`,
    );
    process.exitCode = 1;
  }
  if (generated !== previous) {
    console.error(
      `${output} is stale. Review the input checksums and spellings with npm run corpus:refresh.`,
    );
    process.exitCode = 1;
  }
} else {
  const oldWords = previous ? JSON.parse(previous).words : {};
  reportDifference("+", words, oldWords);
  reportDifference("-", Object.keys(oldWords), credits);
  writeFileSync(output, generated);
  writeFileSync(noticeFile, attribution);
}
