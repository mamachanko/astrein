import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasNoindex } from "../indexing.ts";
import { builtPages } from "../pages.ts";

test("every page in the Pages artifact opts out of indexing", () => {
  for (const page of builtPages()) {
    assert.ok(
      hasNoindex(readFileSync(`dist/${page}`, "utf8")),
      `Missing noindex in ${page}`,
    );
  }
});
