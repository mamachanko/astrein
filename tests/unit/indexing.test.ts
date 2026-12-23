import assert from "node:assert/strict";
import test from "node:test";
import { hasNoindex } from "../indexing.ts";

test("a crawler can read noindex in the HTML head without running scripts", () => {
  const robots = '<meta name="robots" content="noindex">';
  assert.equal(hasNoindex(`<head>${robots}</head>`), true);
  assert.equal(hasNoindex(`<body>${robots}</body>`), false);
  assert.equal(
    hasNoindex(`<script>document.write('${robots}')</script>`),
    false,
  );
});
