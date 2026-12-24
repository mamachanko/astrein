import { hash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { corpusSpelling } from "../../rules/spelling.ts";
import { notices, type Source } from "./notices.ts";

type Credits = Record<string, string[]>;

function reportDifference(sign: "+" | "-", from: string[], other: Credits) {
  for (const word of from) {
    if (!Object.hasOwn(other, word)) console.log(`${sign} ${word}`);
  }
}

function withoutAnnotations(entry: string) {
  let word = "";
  let depth = 0;
  for (const char of entry) {
    if (char === "(") depth++;
    else if (char === ")") {
      if (depth === 0) return "";
      depth--;
    } else if (depth === 0) word += char;
  }
  return depth === 0 ? word.trim() : "";
}

function* spellings(source: string, input: Buffer) {
  for (const line of input.toString("utf8").split(/\r?\n/)) {
    if (source !== "openthesaurus") {
      yield line;
    } else if (!line.startsWith("#")) {
      for (const entry of line.split(";")) {
        yield withoutAnnotations(entry);
      }
    }
  }
}

const credits: Credits = {};
function creditWords(source: string, input: Buffer) {
  for (const line of spellings(source, input)) {
    const word = corpusSpelling(line);
    if (!word) continue;
    credits[word] ??= [];
    if (!credits[word].includes(source)) credits[word].push(source);
  }
}

const additions = readFileSync("corpus/additions.txt");
const sha256: Record<string, string> = {
  "additions.txt": hash("sha256", additions),
};
creditWords("additions.txt", additions);

const sources: Record<string, Source> = JSON.parse(
  readFileSync("corpus/sources.json", "utf8"),
);
for (const [id, source] of Object.entries(sources)) {
  const input = gunzipSync(readFileSync(`corpus/inputs/${id}.gz`));
  sha256[id] = hash("sha256", input);
  if (sha256[id] !== source.sha256) {
    throw new Error(
      `${id} checksum mismatch. Verify the input and its license before updating corpus/sources.json.`,
    );
  }
  creditWords(id, input);
}

const words = Object.keys(credits).sort();
const output = "corpus/generated.json";
const previous = existsSync(output) ? readFileSync(output, "utf8") : "";
const rows = words.map(
  (word) => `    "${word}": ${JSON.stringify(credits[word])}`,
);
const generated = `{
  "sha256": ${JSON.stringify(sha256)},
  "words": {
${rows.join(",\n")}
  }
}
`;
const noticeFile = "corpus/CREDITS.txt";
const attribution = notices(sources, sha256["additions.txt"]);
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
