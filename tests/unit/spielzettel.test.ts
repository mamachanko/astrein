import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import {
  readSpielzettel,
  validateSpielzettel,
} from "../../rules/spielzettel.ts";
import { sampleSpielzettel as sample } from "../spielzettel.ts";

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

test("the fragment holds a gzip member with UTF-8 JSON, encoded as URL-safe Base64", async () => {
  const hash = `#z=${gzipSync(JSON.stringify(sample)).toString("base64url")}`;
  assert.deepEqual((await readSpielzettel(hash))?.record, sample);
});

test("the reader rejects corrupt, oversized and invalid UTF-8 fragments", async () => {
  const json = JSON.stringify(sample);
  const zipped = gzipSync(json).toString("base64url");
  // A gzip comment can bloat even an otherwise tiny record.
  const large = Buffer.from(zipped, "base64url");
  large[3] |= 16;
  const comment = Buffer.alloc(3072, 65);
  const bloated = Buffer.concat([
    large.subarray(0, 10),
    comment,
    Buffer.of(0),
    large.subarray(10),
  ]);
  const malformed = Buffer.concat([
    Buffer.from('{"extra":"'),
    Buffer.of(255),
    Buffer.from(`",${json.slice(1)}`),
  ]);
  for (const hash of [
    `#x=${zipped}`,
    "#z=!",
    `#z=${zipped.slice(0, -4)}`,
    `#z=${bloated.toString("base64url")}`,
    `#z=${gzipSync(" ".repeat(65536) + json).toString("base64url")}`,
    `#z=${gzipSync(malformed).toString("base64url")}`,
  ])
    assert.equal(await readSpielzettel(hash), undefined);
});
