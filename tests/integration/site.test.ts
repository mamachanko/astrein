import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import { hasNoindex } from "../indexing.ts";

test("every page in the Pages artifact opts out of indexing", () => {
  const pages = globSync("**/*.html", { cwd: "dist" });
  assert.ok(pages.includes("index.html"), "Missing dist/index.html");
  for (const page of pages) {
    assert.ok(
      hasNoindex(readFileSync(`dist/${page}`, "utf8")),
      `Missing noindex in ${page}`,
    );
  }
});
