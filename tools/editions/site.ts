import { hash } from "node:crypto";
import { globSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { type EditionData, verifiedEdition } from "./archive.ts";

export function playerData({
  edition,
  corpus,
  pool,
  draw,
  notices,
}: EditionData & { edition: number }) {
  return JSON.stringify({ edition, corpus, pool, draw, notices });
}

export function localFiles() {
  return {
    "activation.json": JSON.stringify({ active: 0 }),
    "editions/0.json": playerData({ edition: 0, ...verifiedEdition() }),
  };
}

export function writeManifest(directory: string) {
  const files: Record<string, string> = {};
  for (const file of globSync(
    [
      "index.html",
      "offline-worker.js",
      "assets/*",
      "activation.json",
      "editions/*.json",
    ],
    { cwd: directory },
  ).sort()) {
    const bytes = readFileSync(join(directory, file));
    files[file] = `sha256-${hash("sha256", bytes, "base64")}`;
  }
  writeFileSync(join(directory, "offline.json"), JSON.stringify(files));
}

export function stageGame(directory: string, files: Record<string, string>) {
  for (const file of globSync("editions/*.json", { cwd: directory }))
    if (!Object.hasOwn(files, file)) unlinkSync(join(directory, file));
  for (const [file, contents] of Object.entries(files))
    writeFileSync(join(directory, file), contents);
  writeManifest(directory);
}
