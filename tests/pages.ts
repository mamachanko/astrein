import assert from "node:assert/strict";
import { globSync } from "node:fs";

export function builtPages() {
  const pages = globSync("**/*.html", { cwd: "dist" });
  assert.ok(pages.includes("index.html"), "Missing dist/index.html");
  return pages;
}
