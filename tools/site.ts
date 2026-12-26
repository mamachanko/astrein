import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPool, type Eligibility } from "../rules/daily.ts";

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

export function gameData(
  words: Record<string, string[]>,
  notices: string,
  selection: Eligibility,
) {
  const corpus = Object.keys(words).sort();
  return { corpus, pool: buildPool(new Set(corpus), selection), notices };
}

export function verifiedGame() {
  const refresh = fileURLToPath(
    new URL("./corpus/refresh.ts", import.meta.url),
  );
  execFileSync(process.execPath, [refresh, "--check"]);
  const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
  const selection = eligibility(
    JSON.parse(readFileSync("corpus/eligibility.json", "utf8")),
    readFileSync("corpus/familiarity.txt", "utf8"),
  );
  return JSON.stringify({
    ...gameData(words, readFileSync("corpus/CREDITS.txt", "utf8"), selection),
    sources: JSON.parse(readFileSync("corpus/sources.json", "utf8")),
  });
}

export function writeManifest(directory: string) {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(directory, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const filename = join(entry.parentPath, entry.name);
    const path = relative(directory, filename).replaceAll("\\", "/");
    if (path === "offline.json") continue;
    files[path] = `sha256-${hash("sha256", readFileSync(filename), "base64")}`;
  }
  writeFileSync(join(directory, "offline.json"), JSON.stringify(files));
}
