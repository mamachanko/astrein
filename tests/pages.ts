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

export function expectedVersion() {
  const commit = expectedRevision().slice(0, 7);
  // The public site only ever serves rollouts.
  if (process.env.ASTREIN_ROLLOUT !== "1" && process.env.ASTREIN_LIVE !== "1")
    return `Testversion · ${commit}`;
  const log = execFileSync("git", ["log", "--first-parent", "--format=%H"], {
    encoding: "utf8",
  });
  return `Version ${log.trim().split("\n").length} · ${commit}`;
}
