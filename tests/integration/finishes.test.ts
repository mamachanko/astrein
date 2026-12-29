import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

function study(
  t: TestContext,
  words: Record<string, string>,
  familiarity = "+AAAA\n",
) {
  const corpus = fixture(t, `${Object.keys(words).join("\n")}\n`);
  corpus.refresh();
  corpus.write("familiarity.txt", familiarity);
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 0,
      minimumVeryCommonShortWords: 1,
      familiaritySha256: hash("sha256", familiarity),
    }),
  );
  const morphology = Object.entries(words)
    .map(([word, reading]) => (reading ? `${word}\n${word} ${reading}\n` : ""))
    .join("");
  return withEvidence(corpus, morphology).report().finishes;
}

const noun = "NN,nom,sing";
const base = { AAAA: noun, ABCDEFG: noun };

test("a rare answer can take a finish past 80 before another isogram scores", (t) => {
  const { pools } = study(t, {
    ...base,
    ["A".repeat(71)]: noun,
    GFEDCBA: noun,
  });
  assert.equal(pools.baseline.denominator, 1);
  assert.deepEqual(pools.baseline.minimumWords, { total: 2, mean: 2 });
  assert.deepEqual(pools.baseline.score, { total: 81, mean: 81 });
  assert.deepEqual(pools.baseline.isograms, { total: 1, mean: 1 });
});

const none = { count: 0, percent: 0 };
const all = { count: 1, percent: 100 };

test("a provisional answer chosen alphabetically has an equally optimal accepted replacement", (t) => {
  const { pools } = study(t, {
    ...base,
    ["A".repeat(60)]: noun,
    AAAAAAAAAA: "",
    BBBBBBBBBA: noun,
  });
  assert.equal(pools.inclusive.minimumWords.total, 3);
  assert.deepEqual(
    pools.inclusive.dependence.inclusive.withoutProvisional.worse,
    none,
  );
});

test("losing only an isogram worsens an otherwise identical finish", (t) => {
  const { pools, comparisons } = study(t, {
    ...base,
    ["A".repeat(60)]: noun,
    GFEDCBA: "V,ppast",
    AAAAAAAAAA: noun,
  });
  const { changes } = comparisons.find(
    (row: { from: string; to: string }) =>
      row.from === "inclusiveTrial" && row.to === "stricterTrial",
  );
  assert.deepEqual(changes.any, all);
  assert.deepEqual(changes.score.changed, none);
  assert.deepEqual(changes.minimumWords.changed, none);
  assert.deepEqual(changes.isograms.decreased, all);
  assert.equal(pools.inclusiveTrial.isograms.total, 2);
  assert.equal(pools.stricterTrial.isograms.total, 1);
  assert.deepEqual(
    pools.inclusiveTrial.dependence.inclusive.withoutProvisional,
    {
      worse: all,
      unreachable: none,
      moreWords: none,
      lowerScore: none,
      fewerIsograms: all,
    },
  );
});

function threeCenters(t: TestContext) {
  // A can replace a participle with an excluded answer for one point less.
  // Removing both takes an extra word. B needs an exclusion and C needs
  // a missing reading to reach the target at all.
  return study(
    t,
    {
      ...base,
      ["A".repeat(12)]: "V,ppast",
      ["A".repeat(11)]: "V,imp",
      ["A".repeat(69)]: noun,
      AAAAA: noun,
      BBBB: noun,
      ["B".repeat(70)]: "V,imp",
      CCCC: noun,
      ["C".repeat(70)]: "",
    },
    "+AAAA\n+BBBB\n+CCCC\n",
  );
}

test("baseline drops each policy's provisional and excluded answers independently", (t) => {
  const { baseline } = threeCenters(t).pools;
  assert.equal(baseline.denominator, 3);
  const { inclusive, stricter } = baseline.dependence;
  const one = { count: 1, percent: 33.33 };
  const two = { count: 2, percent: 66.67 };
  assert.deepEqual(inclusive.withoutProvisional, {
    worse: two,
    unreachable: one,
    moreWords: none,
    lowerScore: one,
    fewerIsograms: none,
  });
  assert.deepEqual(inclusive.withoutExcluded.worse, one);
  assert.deepEqual(inclusive.withoutExcluded.unreachable, one);
  assert.deepEqual(stricter.withoutProvisional.worse, one);
  assert.deepEqual(stricter.withoutProvisional.unreachable, one);
  assert.deepEqual(stricter.withoutExcluded, {
    worse: two,
    unreachable: one,
    moreWords: one,
    lowerScore: none,
    fewerIsograms: none,
  });
});

test("only matched pairs contribute to changes, even when the longer finish earns more points and isograms", (t) => {
  const { pools, comparisons } = threeCenters(t);
  assert.equal(comparisons.length, 9);
  const matched = comparisons.find(
    (row: { from: string; to: string }) =>
      row.from === "baseline" && row.to === "stricter",
  );
  assert.equal(matched.before.denominator, 2);
  assert.equal(matched.before.score.total, 161);
  assert.equal(matched.after.score.total, 164);
  assert.deepEqual(matched.after, pools.stricter);
  const half = { count: 1, percent: 50 };
  assert.deepEqual(
    matched.before.dependence.stricter.withoutExcluded.worse,
    half,
  );
  assert.deepEqual(
    matched.after.dependence.stricter.withoutProvisional.worse,
    half,
  );
  const increase = { changed: half, increased: half, decreased: none };
  assert.deepEqual(matched.changes, {
    denominator: 2,
    any: half,
    minimumWords: increase,
    score: increase,
    isograms: increase,
  });
  const trial = comparisons.find(
    (row: { from: string; to: string }) =>
      row.from === "baseline" && row.to === "baselineTrial",
  );
  assert.equal(trial.changes.denominator, 3);
  assert.deepEqual(trial.changes.any, none);
});

test("an empty intersection has no observed rates or means", (t) => {
  const { comparisons } = study(t, { ...base, ["A".repeat(70)]: "V,imp" });
  const empty = comparisons.find(
    (row: { from: string; to: string }) =>
      row.from === "baseline" && row.to === "inclusive",
  );
  const unavailable = { count: 0, percent: null };
  assert.equal(empty.changes.denominator, 0);
  assert.deepEqual(empty.changes.any, unavailable);
  assert.deepEqual(empty.changes.isograms.changed, unavailable);
  assert.deepEqual(
    empty.before.dependence.stricter.withoutExcluded.worse,
    unavailable,
  );
  assert.deepEqual(empty.after.score, { total: 0, mean: null });
});
