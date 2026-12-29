import { hash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { buildPool } from "../rules/daily.ts";
import type { GameData } from "../rules/game-data.ts";
import { resolveCorpus, type ResolvedCorpus } from "./corpus/resolve.ts";

export function gameData({
  spellings,
  supportedIsogramSets,
  eligibility,
  credits,
  notices,
}: Omit<ResolvedCorpus, "inputs"> & {
  readonly supportedIsogramSets?: ReadonlySet<string>;
}): GameData {
  return {
    corpus: [...spellings].sort(),
    pool: buildPool(spellings, eligibility, supportedIsogramSets),
    notices,
    sources: credits,
  };
}

export function verifiedGame() {
  return JSON.stringify(gameData(resolveCorpus()));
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
