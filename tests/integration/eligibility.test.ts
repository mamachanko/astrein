import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { eligibility } from "../../tools/corpus/resolve.ts";
import { gameData } from "../../tools/site.ts";

test("a candidate cannot use a different frequency snapshot than the one pinned", () => {
  const settings = JSON.parse(readFileSync("corpus/eligibility.json", "utf8"));
  assert.throws(() => eligibility(settings, "REST\n"), /checksum mismatch/i);
});

test("neither eligibility minimum can be negative, fractional or missing", () => {
  const snapshot = readFileSync("corpus/familiarity.txt", "utf8");
  const settings = JSON.parse(readFileSync("corpus/eligibility.json", "utf8"));
  for (const field of ["minimumCommonPoints", "minimumVeryCommonShortWords"]) {
    for (const value of [-1, 0.5, undefined]) {
      assert.throws(
        () => eligibility({ ...settings, [field]: value }, snapshot),
        /nonnegative integers/i,
      );
    }
  }
});

test("the candidate keeps every spelling but counts overlapping forms only once", () => {
  const snapshot = "+MASSE\nMASSE\n+TASTE\n";
  const settings = {
    minimumCommonPoints: 5,
    minimumVeryCommonShortWords: 1,
    familiaritySha256: hash("sha256", snapshot),
  };
  const spellings = new Set([
    "HAMSTER",
    "MASSE",
    "M".repeat(70),
    "T".repeat(70),
  ]);
  const candidate = (minimumCommonPoints: number) =>
    gameData({
      spellings,
      credits: {},
      notices: "",
      eligibility: eligibility({ ...settings, minimumCommonPoints }, snapshot),
    });

  const data = candidate(5);
  assert.deepEqual(data.pool, [{ letters: "AEHMRST", center: "M" }]);
  assert.deepEqual(data.corpus, [...spellings].sort());
  assert.throws(() => candidate(6), /no eligible puzzles/i);
});
