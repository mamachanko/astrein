import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { buildPool } from "../../rules/daily.ts";

export const rulesV1 = {
  draw: "fmix32-v1",
  codec: "ordered-v1",
  spelling: "az-v1",
  scoring: "points-v1",
  solutionOrder: "az-v1",
};

export function editionData(words: Record<string, string[]>, notices: string) {
  const corpus = Object.keys(words).sort();
  return {
    ...rulesV1,
    corpus,
    pool: buildPool(new Set(corpus)),
    sources: corpus.map((word) => words[word]),
    notices,
  };
}

export function verifiedEdition() {
  const refresh = fileURLToPath(
    new URL("../corpus/refresh.ts", import.meta.url),
  );
  execFileSync(process.execPath, [refresh, "--check"]);
  const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
  return editionData(words, readFileSync("corpus/CREDITS.txt", "utf8"));
}

export type EditionData = ReturnType<typeof editionData>;

export function archive(data: EditionData, edition: number) {
  const bytes = gzipSync(JSON.stringify({ edition, ...data }));
  const checksum = `${hash("sha256", bytes)}  ${edition}.json.gz\n`;
  return { bytes, checksum };
}
