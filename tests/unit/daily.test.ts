import assert from "node:assert/strict";
import test from "node:test";
import { berlinDate, buildPool, drawPuzzle } from "../../rules/daily.ts";
import { answerPoints, Round, solutionWords } from "../../rules/round.ts";
import { testData } from "../../web/round/test-data.ts";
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

test("only the date and ordered pool determine the board", () => {
  const { corpus, pool } = testData;
  const date = "2026-03-30";
  const update = { corpus: new Set([...corpus, "HASS"]), pool: [...pool] };
  assert.equal(drawPuzzle({ corpus, pool }, date).center, "H");
  assert.equal(drawPuzzle(update, date).center, "H");
  assert.equal(drawPuzzle({ corpus, pool: pool.slice(1) }, date).center, "S");
});

test("the draw selects the expected daily puzzle, even out of order", () => {
  for (const { instant, ...expected } of dailyExamples.toReversed()) {
    const { corpus, ...puzzle } = drawPuzzle(testData, expected.date);
    assert.deepEqual(puzzle, expected);
  }
});

test("the draw requires a nonempty pool", () => {
  assert.throws(
    () => drawPuzzle({ ...testData, pool: [] }, "2026-03-29"),
    /no eligible puzzle/i,
  );
});

test("the draw requires a real ISO puzzle date", () => {
  for (const date of [
    "2026-02-29",
    "2026-13-01",
    "2026-3-1",
    "2026-03-30T00:00Z",
    "+012345-05",
    "-000001-01",
  ])
    assert.throws(() => drawPuzzle(testData, date), /date/i);
});

test("a rejected draw retries on the same date without taking tomorrow's sample", () => {
  // Mark the two independently calculated indices in a 100,000-entry pool.
  const pool = Array.from({ length: 100_000 }, () => testData.pool[0]);
  pool[33_846] = testData.pool[1];
  pool[5_718] = testData.pool[2];
  const data = { ...testData, pool };

  assert.equal(drawPuzzle(data, "2483-10-18").center, "E");
  assert.equal(drawPuzzle(data, "2483-10-19").center, "S");
});

test("consecutive draws may repeat, independent of later dates", () => {
  for (const [date, center] of [
    ["2026-04-10", "S"],
    ["2064-02-29", "H"],
    ["2026-04-09", "S"],
    ["2026-04-10", "S"],
  ]) {
    assert.equal(drawPuzzle(testData, date).center, center);
  }
});

test("pool eligibility agrees with scoring every solution on overlapping boards", () => {
  const corpus = new Set([
    ...testData.corpus,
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
