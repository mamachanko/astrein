import assert from "node:assert/strict";
import test from "node:test";
import {
  compareFinishes,
  countIsograms,
  totalScore,
} from "../../rules/round.ts";
import { validateSpielzettel } from "../../rules/spielzettel.ts";
import {
  comparisonSpielzettel,
  olderDictionarySpielzettel,
  sampleSpielzettel as sample,
} from "../spielzettel.ts";

test("the family recap has two tied leaders and a stronger example from another player", () => {
  const ada = validateSpielzettel(comparisonSpielzettel);
  const ben = validateSpielzettel(olderDictionarySpielzettel);
  const cleo = validateSpielzettel({
    ...sample,
    answers: olderDictionarySpielzettel.answers,
    details: null,
  });
  assert.ok(ada?.optimal && ben?.optimal && cleo);

  assert.deepEqual(
    [ben.answers.length, ben.score, countIsograms(ben.answers)],
    [8, 87, 2],
  );
  assert.equal(compareFinishes(ben.answers, ben.optimal), 0);
  assert.equal(cleo.optimal, undefined);
  assert.equal(compareFinishes(ben.answers, cleo.answers), 0);
  assert.ok(compareFinishes(ben.answers, ada.answers) < 0);

  assert.ok(compareFinishes(ada.optimal, ben.optimal) < 0);
  assert.deepEqual(
    [ada.optimal.length, totalScore(ada.optimal), countIsograms(ada.optimal)],
    [7, 81, 2],
  );
  assert.deepEqual([ada.score, ben.score, cleo.score], [80, 87, 87]);
  for (const player of [ada, ben, cleo])
    assert.ok(!player.record.answers.includes("STRASSENRENNEN"));
});

test("the March 30 Spielzettel scores exactly 80 with one isogram", () => {
  const result = validateSpielzettel(sample);
  assert.equal(result?.score, 80);
  assert.deepEqual(
    result.answers.filter((answer) => answer.isogram),
    [{ word: "WARTENS", points: 10, isogram: true }],
  );
});

test("every answer must be legal, distinct and needed to cross 80", () => {
  const overshoot = { ...sample, details: null, answers: ["S".repeat(81)] };
  assert.equal(validateSpielzettel(overshoot)?.score, 81);
  for (const answers of [
    null,
    [],
    [1],
    ["S".repeat(79)],
    ["WASSER", "WASSER", ...overshoot.answers],
    [...overshoot.answers, "WASSER"],
    ["SSS", ...overshoot.answers],
    ["WARTEN", ...overshoot.answers],
    ["WASSERX", ...overshoot.answers],
    ["WASSERs", ...overshoot.answers],
  ])
    assert.equal(validateSpielzettel({ ...overshoot, answers }), undefined);
});

test("a first answer worth 80 ends play before a duplicate is possible", () => {
  const record = { ...sample, answers: ["S".repeat(80)] };
  const counts = { shuffles: 1, rejected: 2, duplicates: 0 };
  for (const details of [
    { minutes: 1, events: "MRRA" },
    { minutes: 1, counts },
  ])
    assert.equal(validateSpielzettel({ ...record, details })?.score, 80);
  for (const details of [
    { minutes: 1, events: "DA" },
    { minutes: 1, events: "AD" },
    { minutes: 1, counts: { ...counts, duplicates: 1 } },
  ])
    assert.equal(validateSpielzettel({ ...record, details }), undefined);
});

test("version one identifies a real day and a sorted seven-letter board", () => {
  assert.equal(validateSpielzettel(null), undefined);
  for (const patch of [
    { v: 2 },
    { date: "2026-02-29" },
    { date: "2026-3-30" },
    { center: "" },
    { center: "SW" },
    { center: "X" },
    { center: ["S"] },
    { letters: "AENRTSW" },
    { letters: "AENRSSTW" },
    { letters: "AENRST" },
    { letters: "AENSSTW" },
    { letters: "AENRSTw" },
  ])
    assert.equal(validateSpielzettel({ ...sample, ...patch }), undefined);
});

test("details are unavailable, ordered through the winning answer or totals alone", () => {
  const events = "A".repeat(12);
  const counts = { shuffles: 0, duplicates: 3, rejected: 2 };
  for (const details of [null, { minutes: 1, counts }, { minutes: 1, events }])
    assert.deepEqual(
      validateSpielzettel({ ...sample, details })?.record.details,
      details,
    );

  for (const details of [
    undefined,
    {},
    { minutes: 1 },
    { minutes: 0, events },
    { minutes: 0.5, events },
    { minutes: 1, counts, events },
    { minutes: 1, counts: {} },
    { minutes: 1, counts: { ...counts, rejected: -1 } },
    { minutes: 1, counts: { ...counts, duplicates: 1.5 } },
    ...[
      `D${events}`,
      `Z${events}`,
      `${events}M`,
      `${events}A`,
      events.slice(1),
    ].map((events) => ({ minutes: 1, events })),
  ])
    assert.equal(validateSpielzettel({ ...sample, details }), undefined);
});

test("the comparison keeps both finishes in order, even when they share WARTENS", () => {
  const result = validateSpielzettel(comparisonSpielzettel);
  assert.equal(result?.score, 80);
  assert.deepEqual(result.record, comparisonSpielzettel);
  assert.deepEqual(
    result.answers.map(({ word }) => word),
    sample.answers,
  );
  assert.deepEqual(
    result.optimal?.map(({ word, points, isogram }) => [word, points, isogram]),
    [
      ["STRASSENRENNEN", 14, false],
      ["WASSERSTRASSE", 13, false],
      ["RASTSTAETTEN", 12, false],
      ["WESTERNSTARS", 12, false],
      ["WARNEST", 10, true],
      ["WARTENS", 10, true],
      ["ENTERTASTE", 10, false],
    ],
  );
});

test("only legacy records omit the example and both lists must finish independently", () => {
  assert.equal(validateSpielzettel(sample)?.optimal, undefined);
  const { optimal, ...base } = comparisonSpielzettel;
  for (const record of [
    { ...comparisonSpielzettel, v: 1 },
    { ...comparisonSpielzettel, v: 3 },
    base,
    { ...comparisonSpielzettel, details: undefined },
    ...[
      null,
      "WARTENS",
      [],
      [1],
      Array(1),
      optimal.slice(1),
      [...optimal, "WASSER"],
      [optimal[0], ...optimal.slice(0, 6)],
      ["WARTEN", ...optimal],
      ["WASSERX", ...optimal],
      ["SSS", ...optimal],
    ].map((optimal) => ({ ...base, optimal })),
  ])
    assert.equal(
      validateSpielzettel(record),
      undefined,
      JSON.stringify(record),
    );
});

test("the player may tie the example but cannot outrank it on any deciding measure", () => {
  const { optimal } = comparisonSpielzettel;
  const answers = ["STERNWARTE", ...optimal.slice(0, 6)];
  const record = { ...comparisonSpielzettel, answers, details: null };
  assert.equal(validateSpielzettel(record)?.score, 81);
  for (const weaker of [
    [...optimal.slice(0, 6), "WASSER", "ERNST"],
    [...optimal.slice(0, 6), "TESTSTART"],
    [...optimal.slice(0, 5), "ENTERTASTE", "STERNWARTE"],
  ])
    assert.equal(
      validateSpielzettel({ ...record, optimal: weaker }),
      undefined,
    );
});

test("two tied finishes cannot claim perfection when their words earn 85 together", () => {
  const { optimal } = comparisonSpielzettel;
  const answers = ["WASSERSTRASSEN", ...optimal.slice(1)];
  assert.equal(
    validateSpielzettel({ ...comparisonSpielzettel, answers, details: null }),
    undefined,
  );
});

test("the example must follow the writer's deterministic order", () => {
  const { optimal } = comparisonSpielzettel;
  assert.equal(
    validateSpielzettel({
      ...comparisonSpielzettel,
      optimal: optimal.toReversed(),
    }),
    undefined,
  );
});
