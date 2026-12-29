import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

const command = resolve("tools/corpus/compare.ts");

function example(
  t: TestContext,
  minimumCommonPoints = 160,
  minimumVeryCommonShortWords = 5,
) {
  const long = `${"AE".repeat(72)}A`;
  const corpus = fixture(
    t,
    `ÄBCDFG\nAEBCDFG\nAEEE\nAAEE\nAEAE\nEAEA\n${long}\nABC\nABCDEFGH\n`,
  );
  corpus.write("additions.txt", "äbcdfg\nEEAA\n");
  corpus.refresh();
  const snapshot = `AEBCDFG\n+AEEE\n+AAEE\n+AEAE\n+EAEA\n+EEAA\n${long}\n`;
  corpus.write("familiarity.txt", snapshot);
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints,
      minimumVeryCommonShortWords,
      familiaritySha256: hash("sha256", snapshot),
    }),
  );
  return corpus;
}

function compare(cwd: string) {
  return spawnSync(
    process.execPath,
    ["--permission", "--allow-fs-read=*", command],
    {
      cwd,
      encoding: "utf8",
    },
  );
}

function report(cwd: string) {
  const result = compare(cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return result.stdout;
}

test("the baseline counts colliding spellings once and two eligible centers at both exact minimums", (t) => {
  // 10 isogram points + five short words + 145 points, all shared by two centers.
  const corpus = example(t);
  const { baseline, membership } = JSON.parse(report(corpus.cwd));
  const measured = withEvidence(
    corpus,
    "ÄBCDFG\nÄBCDFG NN,nom,sing\n",
  ).report();
  assert.equal(measured.coverage.denominator, 7);
  assert.deepEqual(measured.membership, membership);
  assert.deepEqual(measured.baseline, baseline);
  assert.doesNotMatch(
    JSON.stringify(measured),
    /ÄBCDFG|AEBCDFG|ABCDEFG|AEEE|EEAA|center|\d{4}-\d{2}-\d{2}/,
  );
  assert.deepEqual(baseline, {
    spellings: 7,
    eligibleLetterSets: 1,
    eligiblePairs: 2,
  });
});

test("repeat runs identify the verified inputs and settings without printing spellings, boards or dates", (t) => {
  const corpus = example(t);
  const output = report(corpus.cwd);
  assert.equal(report(corpus.cwd), output);
  assert.doesNotMatch(
    output,
    /ÄBCDFG|AEBCDFG|ABCDEFG|AEEE|EEAA|center|\d{4}-\d{2}-\d{2}/,
  );
  const { inputs, settings } = JSON.parse(output);
  const digest = (file: string) =>
    hash("sha256", readFileSync(resolve(corpus.cwd, "corpus", file)));
  assert.deepEqual(inputs, {
    corpusSha256: digest("generated.json"),
    creditsSha256: digest("CREDITS.txt"),
    familiaritySha256: digest("familiarity.txt"),
  });
  assert.deepEqual(settings, {
    targetScore: 80,
    minimumWordLength: 4,
    minimumCommonPoints: 160,
    minimumVeryCommonShortWords: 5,
  });
});

test("the read-only comparison reproduces every spelling and eligible pair in the game download", () => {
  const { corpus, pool } = JSON.parse(readFileSync("dist/game.json", "utf8"));
  const { membership, baseline } = JSON.parse(report(process.cwd()));
  assert.equal(baseline.spellings, corpus.length);
  assert.equal(baseline.eligiblePairs, pool.length);
  assert.deepEqual(membership, {
    spellingsSha256: hash("sha256", JSON.stringify(corpus)),
    eligiblePairsSha256: hash("sha256", JSON.stringify(pool)),
  });
});

test("corrupt source metadata stops the report without echoing parser excerpts or paths", (t) => {
  const corpus = example(t);
  corpus.write("sources.json", "AEBCDFG 2030-01-01");
  const result = compare(corpus.cwd);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "Cannot verify corpus sources and additions.\n");
});

test("missing and stale snapshots stop the comparison with only the affected input identified", (t) => {
  const checkFailure = (cwd: string, label: string) => {
    const result = compare(cwd);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, `Cannot verify ${label}.\n`);
  };
  const corpus = example(t);
  corpus.write("familiarity.txt", "AEBCDFG\n");
  checkFailure(corpus.cwd, "familiarity and eligibility settings");
  unlinkSync(resolve(corpus.cwd, "corpus/familiarity.txt"));
  checkFailure(corpus.cwd, "familiarity and eligibility settings");
  const staleNotice = example(t);
  staleNotice.write("CREDITS.txt", "AEBCDFG");
  checkFailure(staleNotice.cwd, "corpus/CREDITS.txt");
  const staleCorpus = example(t);
  staleCorpus.write("additions.txt", "EEAA\n");
  checkFailure(staleCorpus.cwd, "corpus/generated.json");
});

test("a one-point or one-word shortfall leaves no eligible pairs even when all spellings survive", (t) => {
  for (const corpus of [example(t, 161, 5), example(t, 160, 6)]) {
    const { baseline } = JSON.parse(report(corpus.cwd));
    assert.deepEqual(baseline, {
      spellings: 7,
      eligibleLetterSets: 0,
      eligiblePairs: 0,
    });
  }
});
