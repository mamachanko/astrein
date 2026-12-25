import assert from "node:assert/strict";
import test from "node:test";
import { berlinDate, buildPool, drawPuzzle } from "../../rules/daily.ts";
import { answerPoints, Round, solutionWords } from "../../rules/round.ts";
import { testEdition } from "../../web/round/test-edition.ts";
import { dailyExamples } from "../daily-examples.ts";

test("the pool orders eligible sets and centers A–Z, once each", () => {
  const corpus = new Set([
    "WARTENS",
    "T".repeat(69), // 79 points with the isogram
    "S".repeat(70), // exactly 80
    "A".repeat(71),
    "HAMSTER",
    "HAMTERS", // another isogram on the same board
    "H".repeat(60),
    "Z".repeat(80), // no isogram
  ]);
  assert.deepEqual(buildPool(corpus), [
    { letters: "AEHMRST", center: "A" },
    { letters: "AEHMRST", center: "H" },
    { letters: "AEHMRST", center: "S" },
    { letters: "AEHMRST", center: "T" },
    { letters: "AENRSTW", center: "A" },
    { letters: "AENRSTW", center: "S" },
  ]);
});

test("no eligible puzzle reports an empty pool, even with non-A–Z spellings", () => {
  const corpus = new Set([
    "HAMSTER",
    "H".repeat(69),
    "HAMSTÄR",
    "Ä".repeat(70),
  ]);
  assert.throws(() => buildPool(corpus), /no eligible puzzle/i);
});

test("each center needs both enough common points and enough very common short words", () => {
  const veryCommonShort = new Set(["REST", "NEST", "RAST", "NASE", "ERNST"]);
  const long = "S".repeat(151);
  const shorter = "S".repeat(150);
  const common = new Set([...veryCommonShort, long, "T".repeat(160)]);
  const corpus = new Set([...common, "WARTENS", "STRESS", "S".repeat(64)]);
  const eligibility = {
    settings: { minimumCommonPoints: 160, minimumVeryCommonShortWords: 5 },
    common,
    veryCommonShort,
  };
  // S has exactly 151 + 4 + 5 points. T has more points but misses NASE.
  const pool = buildPool(corpus, eligibility);
  assert.deepEqual(pool, [{ letters: "AENRSTW", center: "S" }]);
  const round = new Round({ ...pool[0], corpus });
  assert.deepEqual(round.submit("WARTENS"), { word: "WARTENS", points: 10 });
  assert.deepEqual(round.submit("STRESS"), { word: "STRESS", points: 6 });
  round.submit("S".repeat(64));
  assert.equal(round.score, 80);
  assert.ok(round.finished);

  assert.deepEqual(
    buildPool(corpus, {
      ...eligibility,
      settings: { minimumCommonPoints: 161, minimumVeryCommonShortWords: 4 },
    }),
    [{ letters: "AENRSTW", center: "T" }],
  );

  // S still has five short words but only 159 common points.
  common.delete(long);
  common.add(shorter);
  corpus.add(shorter);
  assert.throws(() => buildPool(corpus, eligibility), /no eligible puzzles/i);
});

test("the Berlin puzzle changes at midnight on both 23- and 25-hour days", () => {
  for (const [instant, date] of [
    ["2026-03-28T22:59:59Z", "2026-03-28"],
    ["2026-03-28T23:00:00Z", "2026-03-29"],
    ["2026-03-29T21:59:59Z", "2026-03-29"],
    ["2026-03-29T22:00:00Z", "2026-03-30"],
    ["2026-10-24T21:59:59Z", "2026-10-24"],
    ["2026-10-24T22:00:00Z", "2026-10-25"],
    ["2026-10-25T22:59:59Z", "2026-10-25"],
    ["2026-10-25T23:00:00Z", "2026-10-26"],
  ]) {
    assert.equal(berlinDate(new Date(instant)), date, instant);
  }
});

test("the edition reproduces each daily puzzle directly, even out of order", () => {
  for (const { instant, ...expected } of dailyExamples.toReversed()) {
    const { corpus, ...puzzle } = drawPuzzle(testEdition, expected.date);
    assert.deepEqual(puzzle, { edition: 1, ...expected });
  }
});

test("the reader cannot substitute its own draw rule or fill in an empty pool", () => {
  const date = "2026-03-29";
  assert.throws(
    () => drawPuzzle({ ...testEdition, draw: "future" }, date),
    /unsupported draw/i,
  );
  assert.throws(
    () => drawPuzzle({ ...testEdition, pool: [] }, date),
    /no eligible puzzle/i,
  );
});

test("the draw requires a real ISO puzzle date and a valid edition number", () => {
  for (const date of [
    "2026-02-29",
    "2026-13-01",
    "2026-3-1",
    "2026-03-30T00:00Z",
    "+012345-05",
    "-000001-01",
  ])
    assert.throws(() => drawPuzzle(testEdition, date), /date/i);
  for (const edition of [-1, 0.1, 65025])
    assert.throws(
      () => drawPuzzle({ ...testEdition, edition }, "2026-03-29"),
      /edition/i,
    );
});

test("a rejected draw retries on the same date without taking tomorrow's sample", () => {
  // Mark the two independently calculated indices in a 5,000-entry pool.
  const pool = Array.from({ length: 5_000 }, () => testEdition.pool[0]);
  pool[2_690] = testEdition.pool[1];
  pool[4_990] = testEdition.pool[2];
  const edition = { ...testEdition, edition: 4, pool };

  assert.equal(drawPuzzle(edition, "2018-07-21").center, "E");
  assert.equal(drawPuzzle(edition, "2018-07-22").center, "S");
});

test("consecutive draws may repeat, independent of later dates and other editions", () => {
  const update = { ...testEdition, edition: 42 };
  for (const [edition, date, center] of [
    [testEdition, "2026-10-25", "E"],
    [testEdition, "2064-02-29", "H"],
    [update, "2026-10-25", "H"],
    [testEdition, "2026-10-24", "E"],
    [testEdition, "2026-10-25", "E"],
  ] as const) {
    assert.equal(drawPuzzle(edition, date).center, center);
  }
});

test("pool eligibility agrees with scoring every solution on overlapping boards", () => {
  const corpus = new Set([
    ...testEdition.corpus,
    "AEHMRST",
    "AENRSTZ",
    "AENRSTZZ",
    "ZZZZ",
    "Z".repeat(60),
    "AEHNRSTZ", // a word spanning two boards
    "ß".repeat(90),
    "HER",
  ]);
  const expected = ["AEHMRST", "AENRSTW", "AENRSTZ"].flatMap((letters) =>
    [...letters]
      .map((center) => ({ letters, center }))
      .filter((board) => {
        const words = solutionWords({ ...board, corpus });
        return words.reduce((sum, word) => sum + answerPoints(word), 0) >= 80;
      }),
  );
  assert.deepEqual(buildPool(corpus), expected);
});
