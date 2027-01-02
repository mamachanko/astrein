import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { corpusSpelling } from "../../rules/spelling.ts";
import { notices, type Source } from "./notices.ts";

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

export function readInputs(
  onForm?: (spelling: string | undefined, form: string, source: string) => void,
) {
  const credits: Record<string, string[]> = {};
  function creditWords(source: string, input: Buffer) {
    for (const line of spellings(source, input)) {
      const word = corpusSpelling(line);
      onForm?.(word, line, source);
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
  return {
    words,
    credits,
    generated,
    sources,
    attribution: notices(sources, sha256["additions.txt"]),
  };
}
