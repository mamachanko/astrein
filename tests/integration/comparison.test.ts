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
  additions = "",
  familiarity = "",
) {
  const long = `${"AE".repeat(72)}A`;
  const corpus = fixture(
    t,
    `ÄBCDFG\nAEBCDFG\nAEEE\nAAEE\nAEAE\nEAEA\n${long}\nABC\nABCDEFGH\n`,
  );
  corpus.write("additions.txt", `äbcdfg\nEEAA\n${additions}`);
  corpus.refresh();
  const snapshot = `AEBCDFG\n+AEEE\n+AAEE\n+AEAE\n+EAEA\n+EEAA\n${long}\n${familiarity}`;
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

// Captured from the untrimmed game download before adoption.
test("the read-only comparison still reproduces every baseline spelling and eligible pair", () => {
  const { membership, baseline } = JSON.parse(report(process.cwd()));
  assert.deepEqual(baseline, {
    spellings: 325_662,
    eligibleLetterSets: 4_859,
    eligiblePairs: 24_714,
  });
  assert.deepEqual(membership, {
    spellingsSha256:
      "e395e3e6491a27021568520ebeac57e861a2737241e353c3c42bc7962198aa72",
    eligiblePairsSha256:
      "7b595df7373f631733565e5a8aaf46cb5da668204325e90f598c7438329e8bd2",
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

test("the sole isogram supplies the last ten common points in both eligible centers until the stricter trim removes it", (t) => {
  const corpus = example(t);
  const { puzzles } = withEvidence(corpus, "ÄBCDFG\nabcden V,ppast\n").report();
  const both = { eligibleLetterSets: 1, eligiblePairs: 2 };
  assert.deepEqual(puzzles.pools.baseline, both);
  assert.deepEqual(puzzles.pools.inclusive, both);
  assert.deepEqual(puzzles.pools.stricter, {
    eligibleLetterSets: 0,
    eligiblePairs: 0,
  });
  const loss = puzzles.comparisons.find(
    (c: { from: string; to: string }) =>
      c.from === "inclusive" && c.to === "stricter",
  );
  assert.equal(loss.lost, 2);
  assert.equal(loss.overlappingFailures.noIsogram, 2);
  assert.equal(loss.overlappingFailures.insufficientCommonPoints, 2);
});

test("the trial needs positive support even in the baseline and keeps a provisional isogram's points beside a rare supported one", (t) => {
  const alone = withEvidence(example(t), "ÄBCDFG\nabcden V,ppast\n").report();
  const empty = { eligibleLetterSets: 0, eligiblePairs: 0 };
  assert.deepEqual(alone.puzzles.pools.baselineTrial, empty);
  assert.deepEqual(alone.puzzles.pools.inclusiveTrial, empty);

  for (const reading of ["NN,nom,plu", "V,inf", "ADJ,pos,<pred>"]) {
    const corpus = example(t, 160, 5, "GFDCBEA\n");
    const { puzzles } = withEvidence(
      corpus,
      `ÄBCDFG\nabcden V,ppast\nGFDCBEA\nGFDCBEA ${reading}\n`,
    ).report();
    const both = { eligibleLetterSets: 1, eligiblePairs: 2 };
    assert.deepEqual(puzzles.pools.baselineTrial, both);
    assert.deepEqual(puzzles.pools.inclusiveTrial, both);
    assert.deepEqual(puzzles.pools.stricterTrial, empty);
  }
});

test("each comparison matches pairs by letters and center, keeping the set even when only one center survives", (t) => {
  // Losing AEEE costs both centers a point and a short word. AAAA can
  // replace both for A alone, and only while bare participles survive.
  const corpus = example(t, 160, 5, "AAAA\n", "+AAAA\n");
  const { puzzles } = withEvidence(
    corpus,
    "ÄBCDFG\nÄBCDFG NN,nom,sing\nAEEE\naeen V,imp\nAAAA\naaen V,ppast\n",
  ).report();
  assert.deepEqual(puzzles.pools.inclusiveTrial, {
    eligibleLetterSets: 1,
    eligiblePairs: 1,
  });
  assert.equal(puzzles.comparisons.length, 9);
  for (const [from, to, retained, lost] of [
    ["baseline", "inclusive", 1, 1],
    ["baseline", "stricter", 0, 2],
    ["inclusive", "stricter", 0, 1],
    ["baselineTrial", "inclusiveTrial", 1, 1],
    ["baselineTrial", "stricterTrial", 0, 2],
    ["inclusiveTrial", "stricterTrial", 0, 1],
    ["baseline", "baselineTrial", 2, 0],
    ["inclusive", "inclusiveTrial", 1, 0],
    ["stricter", "stricterTrial", 0, 0],
  ] as const) {
    const change = puzzles.comparisons.find(
      (c: { from: string; to: string }) => c.from === from && c.to === to,
    );
    assert.equal(change.retained, retained);
    assert.equal(change.lost, lost);
    assert.equal(change.gained, 0);
    assert.equal(change.overlappingFailures.insufficientCommonPoints, lost);
    assert.equal(
      change.overlappingFailures.insufficientVeryCommonShortWords,
      lost,
    );
  }
});

test("failed checks overlap on lost pairs and the trial rejects accepted isograms outside its definition", (t) => {
  const corpus = example(t);
  const { puzzles } = withEvidence(
    corpus,
    `ÄBCDFG
ÄBCDFG NNP
ÄBCDFG ADV
ÄBCDFG ADJ,comp
AEEE
aeen V,imp
${"AE".repeat(72)}A
aeen V,imp
`,
  ).report();
  const losses = (to: string) =>
    puzzles.comparisons.find(
      (c: { from: string; to: string }) => c.from === "baseline" && c.to === to,
    );
  assert.equal(losses("inclusive").lost, 2);
  assert.deepEqual(losses("inclusive").overlappingFailures, {
    noIsogram: 0,
    belowTarget: 2,
    insufficientCommonPoints: 2,
    insufficientVeryCommonShortWords: 2,
    noSupportedIsogram: 0,
  });
  assert.equal(losses("baselineTrial").lost, 2);
  assert.deepEqual(losses("baselineTrial").overlappingFailures, {
    noIsogram: 0,
    belowTarget: 0,
    insufficientCommonPoints: 0,
    insufficientVeryCommonShortWords: 0,
    noSupportedIsogram: 2,
  });
});

test("a name tagged as a noun remains playable but cannot support the only isogram", (t) => {
  for (const tag of ["name", "proper-noun"]) {
    const { report } = withEvidence(example(t), "", [
      {
        lang_code: "de",
        word: "ÄBCDFG",
        pos: "noun",
        tags: [tag, "nominative"],
      },
    ]);
    const { pools } = report().puzzles;
    for (const corpus of ["baseline", "inclusive", "stricter"]) {
      assert.equal(pools[corpus].eligiblePairs, 2);
      assert.equal(pools[`${corpus}Trial`].eligiblePairs, 0);
    }
    assert.deepEqual(report("--lookup", "ÄBCDFG").lookup.inclusive.accepted, [
      "name",
    ]);
  }
});
