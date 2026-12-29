import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

function report(
  t: TestContext,
  forms: Record<string, string>,
  short = "+AAAA\n",
) {
  const corpus = fixture(t, Object.keys(forms).join("\n"));
  corpus.refresh();
  corpus.write("familiarity.txt", short);
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 1,
      minimumVeryCommonShortWords: 1,
      familiaritySha256: hash("sha256", short),
    }),
  );
  const morphology = Object.entries(forms)
    .map(([word, readings]) => `${word}\n${readings}\n`)
    .join("");
  return withEvidence(corpus, morphology).report().families;
}

const one = { count: 1, percent: 100 };
const none = { count: 0, percent: 0 };

test("one headword can win in two answers for 80 even though the optimum scores 83", (t) => {
  const { pools } = report(t, {
    AAAA: "Short NN,nom",
    ABCDEFG: "Other NN,nom",
    ["A".repeat(43)]: "Long NN,nom",
    ["A".repeat(40)]: "Root NN,nom,sing",
    [`${"A".repeat(39)}B`]: "Root NN,nom,plu",
  });
  assert.equal(pools.baseline.denominator, 1);
  assert.deepEqual(pools.baseline.singleHeadword, {
    demonstrated: one,
    impossible: none,
    uncertain: none,
  });
});

test("three forms totalling 81 need an extra answer and multiple cases never score twice", (t) => {
  const { pools } = report(t, {
    AAAA: "Short NN,nom",
    ABCDEFG: "Other NN,nom",
    ["A".repeat(53)]: "Long NN,nom",
    ["A".repeat(27)]: "Root NN,nom,sing\nRoot NN,acc,sing",
    [`${"A".repeat(26)}B`]: "Root NN,nom,plu",
    [`${"A".repeat(26)}C`]: "Root NN,dat,plu",
  });
  assert.deepEqual(pools.baseline.singleHeadword.impossible, one);
});

test("competing and missing headwords can make a single-family win uncertain", (t) => {
  for (const reading of ["Root NN,nom,plu\nRival NN,nom", ""]) {
    const { pools } = report(t, {
      AAAA: "Short NN,nom",
      ABCDEFG: "Other NN,nom",
      ["A".repeat(40)]: "Root NN,nom,sing",
      [`${"A".repeat(39)}B`]: reading,
    });
    const { singleHeadword, ambiguousHeadword, missingHeadword } =
      pools.baseline;
    assert.deepEqual(singleHeadword.uncertain, one);
    assert.deepEqual(ambiguousHeadword, reading ? one : none);
    assert.deepEqual(missingHeadword, reading ? none : one);
  }
});

test("a tied optimum can use two forms of each gendered headword despite the alphabetical example", (t) => {
  const { pools } = report(t, {
    AAAA: "Short NN,nom",
    ABCDEFG: "Other NN,nom",
    ["A".repeat(20)]: "Waber NN,nom,sing,masc",
    [`${"A".repeat(19)}B`]: "Waber NN,nom,plu,masc",
    [`${"A".repeat(19)}C`]: "Waber NN,gen,sing,masc",
    [`${"A".repeat(19)}D`]: "Waberin NN,nom,sing,fem",
    [`${"A".repeat(19)}E`]: "Waberin NN,nom,plu,fem",
  });
  assert.deepEqual(pools.baseline.variedOptimum.demonstrated, one);
  assert.deepEqual(pools.inclusive.variedOptimum.demonstrated, one);
});

test("a varied win at 80 or with one fewer isogram cannot replace the optimum at 81", (t) => {
  for (const points of [9, 10]) {
    const { pools } = report(t, {
      AAAA: "Short NN,nom",
      ABCDEFG: "Root NN,nom",
      ["A".repeat(36)]: "Root NN,nom,sing",
      ["A".repeat(35)]: "Root NN,nom,plu",
      ["A".repeat(points)]: "Else NN,nom",
    });
    assert.deepEqual(pools.baseline.variedOptimum.impossible, one);
    assert.deepEqual(pools.baseline.singleHeadword.demonstrated, one);
  }
});

test("variety is uncertain only when a possible family assignment could change it", (t) => {
  for (const [reading, outcome] of [
    ["Root NN,nom\nRival NN,nom", "uncertain"],
    ["", "uncertain"],
    ["Rival NN,nom\nOther NN,nom", "demonstrated"],
  ]) {
    const { pools } = report(t, {
      AAAA: "",
      ABCDEFG: "Other NN,nom",
      ["A".repeat(29)]: "Root NN,nom,sing",
      ["A".repeat(28)]: "Root NN,nom,plu",
      ["A".repeat(27)]: reading,
    });
    assert.deepEqual(pools.baseline.variedOptimum[outcome], one);
    assert.deepEqual(pools.baseline.missingHeadword, one);
    assert.deepEqual(
      pools.baseline.optimalCandidates.missingHeadword,
      reading ? none : one,
    );
    assert.deepEqual(
      pools.baseline.optimalCandidates.ambiguousHeadword,
      reading ? one : none,
    );
  }
});

test("five required answers cannot fit into two headwords even when one has both readings", (t) => {
  for (const [extra, outcome] of [
    ["", "impossible"],
    ["\nThird NN,nom", "uncertain"],
  ]) {
    const { pools } = report(t, {
      AAAA: "",
      ABCDEFG: "Other NN,nom",
      ["A".repeat(16)]: "First NN,nom,sing",
      [`${"A".repeat(15)}B`]: "First NN,nom,plu",
      [`${"A".repeat(15)}C`]: `Second NN,nom,sing${extra}`,
      [`${"A".repeat(15)}D`]: "Second NN,nom,plu",
      [`${"A".repeat(15)}E`]: "First NN,nom\nSecond NN,nom",
    });
    assert.deepEqual(pools.baseline.variedOptimum[outcome], one);
  }
});

test("a choice at the cutoff guarantees variety whichever family the ambiguous answer belongs to", (t) => {
  // 22 + 21 + 20 are required. Either 17-point ending reaches 80.
  const { pools } = report(t, {
    AAAA: "",
    ABCDEFG: "Other NN,nom",
    ["A".repeat(22)]: "First NN,nom\nSecond NN,nom",
    ["A".repeat(21)]: "First NN,nom",
    ["A".repeat(20)]: "Second NN,nom",
    ["A".repeat(17)]: "First NN,nom,plu",
    [`${"A".repeat(16)}B`]: "Second NN,nom,plu",
  });
  assert.deepEqual(pools.baseline.variedOptimum.demonstrated, one);
});

test("matched pools score each corpus on just the retained center and mark empty trials unavailable", (t) => {
  const { pools, comparisons } = report(
    t,
    {
      AAAA: "Short NN,nom",
      BBBB: "Lost NN,dat",
      ABCDEFG: "Other NNP",
      ["A".repeat(27)]: "Root NN,nom,sing",
      [`${"A".repeat(26)}C`]: "Root NN,nom,plu",
      [`${"A".repeat(26)}D`]: "Root NN,gen",
      ["A".repeat(26)]: "Else NN,nom",
      ["B".repeat(41)]: "Another NN,nom",
      ["B".repeat(40)]: "Last NN,nom",
    },
    "+AAAA\n+BBBB\n",
  );
  assert.equal(pools.baseline.denominator, 2);
  assert.deepEqual(pools.baseline.singleHeadword.demonstrated, {
    count: 1,
    percent: 50,
  });
  assert.equal(comparisons.length, 9);
  const match = (from: string, to: string) =>
    comparisons.find(
      (row: { from: string; to: string }) => row.from === from && row.to === to,
    );
  for (const trim of ["inclusive", "stricter"]) {
    const { before, after } = match("baseline", trim);
    assert.equal(before.denominator, 1);
    assert.deepEqual(before.singleHeadword.demonstrated, one);
    assert.deepEqual(before.variedOptimum.impossible, one);
    assert.deepEqual(after, pools[trim]);
    assert.deepEqual(after.singleHeadword.impossible, one);
    assert.deepEqual(after.variedOptimum.demonstrated, one);
    const empty = match(trim, `${trim}Trial`);
    assert.equal(empty.before.denominator, 0);
    assert.deepEqual(empty.after, pools[`${trim}Trial`]);
    assert.deepEqual(empty.before.variedOptimum.demonstrated, {
      count: 0,
      percent: null,
    });
    assert.equal(empty.after.singleHeadword.impossible.percent, null);
  }
});

test("a proven gain in variety stays separate from a newly uncertain finish on another retained center", (t) => {
  // Both centers lose a third 27-point case form. Only one replacement
  // has a known, distinct headword. A third center loses eligibility.
  const { comparisons } = report(
    t,
    {
      AAAA: "Short NN,nom",
      BBBB: "Short NN,nom",
      CCCC: "Lost NN,dat",
      ABCDEFG: "Other NN,nom",
      [`${"AB".repeat(13)}A`]: "Root NN,nom,sing",
      [`${"AB".repeat(13)}B`]: "Root NN,nom,plu",
      [`${"AB".repeat(13)}C`]: "Root NN,gen",
      ["A".repeat(26)]: "Else NN,nom",
      ["B".repeat(26)]: "",
      ["C".repeat(70)]: "Another NN,nom",
    },
    "+AAAA\n+BBBB\n+CCCC\n",
  );
  const { transitions } = comparisons.find(
    (row: { from: string; to: string }) =>
      row.from === "baseline" && row.to === "inclusive",
  );
  assert.deepEqual(transitions.variedOptimum.impossible, {
    demonstrated: 1,
    impossible: 0,
    uncertain: 1,
  });
  assert.deepEqual(transitions.singleHeadword.demonstrated, {
    demonstrated: 0,
    impossible: 1,
    uncertain: 1,
  });
});
