import { hash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { resolveRelease } from "./corpus/selection.ts";

export { gameData } from "./corpus/selection.ts";

export function verifiedGame() {
  return JSON.stringify(resolveRelease());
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
