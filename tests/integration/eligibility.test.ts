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
      supportedIsogramSets: new Set(["AEHMRST"]),
      credits: {},
      notices: "",
      eligibility: eligibility({ ...settings, minimumCommonPoints }, snapshot),
    });

  const data = candidate(5);
  assert.deepEqual(data.pool, [{ letters: "AEHMRST", center: "M" }]);
  assert.deepEqual(data.corpus, [...spellings].sort());
  assert.throws(() => candidate(6), /no eligible puzzles/i);
});

test("a build without isogram support cannot fall back to the old pool", () => {
  const snapshot = "ABCDEFG\n";
  const baseline = {
    spellings: new Set(["ABCDEFG", "A".repeat(70)]),
    eligibility: eligibility(
      {
        minimumCommonPoints: 10,
        minimumVeryCommonShortWords: 0,
        familiaritySha256: hash("sha256", snapshot),
      },
      snapshot,
    ),
    credits: {},
    notices: "",
  };
  // @ts-expect-error Node also runs the build without type checking.
  assert.throws(() => gameData(baseline), /missing isogram support/i);
});

test("the builder rejects malformed public credits without echoing their contents", () => {
  const credit = {
    name: "Example",
    url: "https://example.org/",
    notice: "CC0",
  };
  for (const change of [
    { name: "  " },
    { notice: "" },
    { url: "https:// " },
    { url: "http://example.org/" },
    { name: { readings: ["private-example"] } },
    { notice: ["private-example"] },
    { url: ["https://example.org/"] },
  ]) {
    assert.throws(
      () =>
        gameData({
          spellings: new Set(["ABCDEFG", "A".repeat(70)]),
          supportedIsogramSets: new Set(["ABCDEFG"]),
          eligibility: {
            settings: {
              minimumCommonPoints: 0,
              minimumVeryCommonShortWords: 0,
            },
            common: new Set(),
            veryCommonShort: new Set(),
          },
          // @ts-expect-error Source metadata comes from JSON.
          credits: { example: { ...credit, ...change } },
          notices: "",
        }),
      { message: "Invalid source credit." },
    );
  }
});

test("a rare supported isogram qualifies its set and leaves every other isogram playable", () => {
  const provisional = "GFEDCBA";
  const name = "BCDEFGA";
  const rare = "CABDEFG";
  const common = new Set(["A".repeat(50)]);
  const credits = {
    example: { name: "Example", url: "https://example.org/", notice: "CC0" },
  };
  const candidate = (words: string[], supportedIsogramSets: Set<string>) =>
    gameData({
      spellings: new Set([...common, ...words]),
      supportedIsogramSets,
      eligibility: {
        settings: { minimumCommonPoints: 50, minimumVeryCommonShortWords: 0 },
        common,
        veryCommonShort: new Set(),
      },
      credits,
      notices: "Example (CC0)",
    });

  const supported = new Set(["ABCDEFG"]);
  const extra = "A".repeat(20);
  for (const word of [provisional, name]) {
    assert.throws(
      () => candidate([word, extra], new Set()),
      /no eligible puzzles/i,
    );
  }
  // With only 50 other points, each of the three isograms must earn ten.
  assert.throws(
    () => candidate([rare, provisional], supported),
    /no eligible puzzles/i,
  );
  assert.deepEqual(candidate([rare, provisional, name], supported), {
    corpus: ["A".repeat(50), name, rare, provisional],
    pool: [{ letters: "ABCDEFG", center: "A" }],
    sources: credits,
    notices: "Example (CC0)",
  });
});

test("losing one common solution drops only its center on a supported set", () => {
  const veryCommonShort = new Set([
    "AAAAB",
    "AAABA",
    "AABAA",
    "ABAAA",
    "BAAAA",
  ]);
  // Both centers share 25 + 134 common points and need one more each.
  const common = new Set([...veryCommonShort, "AB".repeat(67), "AAAA", "BBBB"]);
  const spellings = new Set([...common, "HABCDEF", "GABCDEF"]);
  const candidate = () =>
    gameData({
      spellings,
      supportedIsogramSets: new Set(["ABCDEFG"]),
      eligibility: {
        settings: { minimumCommonPoints: 160, minimumVeryCommonShortWords: 5 },
        common,
        veryCommonShort,
      },
      credits: {},
      notices: "",
    });

  assert.deepEqual(candidate().pool, [
    { letters: "ABCDEFG", center: "A" },
    { letters: "ABCDEFG", center: "B" },
  ]);
  spellings.delete("AAAA");
  assert.deepEqual(candidate().pool, [{ letters: "ABCDEFG", center: "B" }]);
});
