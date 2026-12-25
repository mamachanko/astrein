import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { buildPool, type Eligibility } from "../../rules/daily.ts";
import { rulesV1 } from "../../rules/edition.ts";
import { releaseFile } from "../github.ts";

export { rulesV1 };

export const eligibilityFile = "corpus/eligibility.json";
export const familiarityFile = "corpus/familiarity.txt";

type Settings = Eligibility["settings"] & {
  familiaritySha256: string;
};

export function eligibility(settings: Settings, snapshot: string) {
  for (const minimum of [
    settings?.minimumCommonPoints,
    settings?.minimumVeryCommonShortWords,
  ]) {
    if (!Number.isSafeInteger(minimum) || minimum < 0)
      throw new Error("Eligibility minimums must be nonnegative integers");
  }
  if (hash("sha256", snapshot) !== settings.familiaritySha256)
    throw new Error("Word frequency snapshot checksum mismatch");
  const common = new Set<string>();
  const veryCommonShort = new Set<string>();
  for (const line of snapshot.trimEnd().split("\n")) {
    const marked = line.startsWith("+");
    const word = marked ? line.slice(1) : line;
    common.add(word);
    if (marked) veryCommonShort.add(word);
  }
  return { settings, common, veryCommonShort };
}

export function editionData(
  words: Record<string, string[]>,
  notices: string,
  rules = rulesV1,
  selection?: ReturnType<typeof eligibility>,
) {
  const corpus = Object.keys(words).sort();
  return {
    ...rules,
    ...(selection && { eligibility: selection.settings }),
    corpus,
    pool: buildPool(new Set(corpus), selection),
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
  const selection = eligibility(
    JSON.parse(readFileSync(eligibilityFile, "utf8")),
    readFileSync(familiarityFile, "utf8"),
  );
  return editionData(
    words,
    readFileSync("corpus/CREDITS.txt", "utf8"),
    rulesV1,
    selection,
  );
}

export type EditionData = ReturnType<typeof editionData>;

export function archive(data: EditionData, edition: number) {
  const bytes = gzipSync(JSON.stringify({ edition, ...data }));
  return releaseFile(`${edition}.json.gz`, bytes);
}
