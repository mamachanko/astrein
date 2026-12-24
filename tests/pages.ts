import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";

export function builtPages() {
  const pages = globSync("**/*.html", { cwd: "dist" });
  assert.ok(pages.includes("index.html"), "Missing dist/index.html");
  return pages;
}

export function expectedRevision() {
  return (
    process.env.ASTREIN_RESTORE ??
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  );
}
