import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeFingerprint,
  encodeFingerprint,
  fingerprintEdition,
} from "../../rules/fingerprint.ts";

// Fixed vectors computed with the Python encoder in research/decoder/exercise.py
// at 3b23dbff, using the invented solutions below.
const letters = [..."AEINRST"];
const short = letters.flatMap((a) =>
  letters.flatMap((b) => letters.map((c) => `E${a}${b}${c}`)),
);
const last = "E".repeat(63);
const puzzle = {
  letters: "AEINRST",
  center: "E",
  corpus: new Set(["STEIRAN", last, ...short.toReversed()]),
  edition: 0,
  codec: "ordered-v1",
};
const eighteen = [...short.slice(0, 17), last];
const threeRows = "⠁⠁⠁⡳⢒⠗⢴⢽⣒⠻⠑⣾⠤⡇⠒⡭⠭⠄⠐⠝⠜";
const nineteen = [...short.slice(0, 18), last];
const fourRows = "⠁⠫⠁⠁⠁⠁⠁⠁⠁⢔⡞⣹⡆⢹⣞⡲⢫⢍⡼⠁⣜⡲⣠⠜⠎⢋⢤⠛";

test("18 answers reaching exactly 80 fit in three rows with edition zero", () => {
  assert.equal(encodeFingerprint(puzzle, eighteen), threeRows);
});

test("19 answers need four rows even when this particular rank fits in three", () => {
  assert.equal(
    encodeFingerprint({ ...puzzle, edition: 42 }, nineteen),
    fourRows,
  );
});

test("the two leading digits identify the edition before loading the puzzle", () => {
  assert.equal(fingerprintEdition(threeRows), 0);
  assert.equal(fingerprintEdition(fourRows), 42);
  assert.equal(fingerprintEdition(`⠂⠁${threeRows.slice(2)}`), 255);
});

test("recognize only complete nonblank Braille blocks before reading the edition", () => {
  for (const text of [
    threeRows.slice(1),
    threeRows.slice(7),
    `\u2800${threeRows.slice(1)}`,
    `${threeRows.slice(0, -1)}x`,
    `${threeRows.slice(0, -1)}\u200b`,
  ])
    assert.throws(() => fingerprintEdition(text), /fingerprint/i);
});

test("recover the finishing answer, points and overshoot in discovery order", () => {
  const round = decodeFingerprint({ ...puzzle, edition: 42 }, fourRows);
  assert.deepEqual(
    round.answers.map((a) => a.word),
    nineteen,
  );
  assert.equal(round.answers.at(-1)?.points, 63);
  assert.equal(round.score, 81);
});

test("80 one-point answers survive arbitrary line breaks in the highest edition", () => {
  const block =
    "⣿⣿⠁⠁⠁⠁⠁⠁⠆⡹⣽⣺⣽⣔⡘⣷⢠⣰⢏⣨⢽⠭⣑⠛⣭⣫⡃⡼⣁⢅⡼⢈⢌⣳⢕⡲⡡⡺⣨⠾⠨⢼⢄⠤⡄⡌⣈⡲⣚⣔⣃⠘⢈⣂⡍⣌⠙⡘⠍⡷⡥⣞⢤⡐⡼⣆⡃⢫⢒⢍⡨⣊⠍⡞⣍⡷⠌⠼⢗⠜⠩⣗⣫⠄⣄⠜⣟⡥⡥⣛⣢";
  const words = short.slice(0, 80).reverse();
  const daily = { ...puzzle, edition: 65_024 };
  assert.equal(encodeFingerprint(daily, words), block);
  const wrapped = [...block].join(" \r\n\t");
  assert.equal(fingerprintEdition(wrapped), 65_024);
  assert.deepEqual(
    decodeFingerprint(daily, wrapped).answers.map((a) => a.word),
    words,
  );
});

test("reject an extra or missing row of zero padding even if the rank is unchanged", () => {
  const tooWide = "⠁".repeat(7) + threeRows;
  const tooShort = fourRows.slice(0, 2) + fourRows.slice(9);
  assert.throws(() => decodeFingerprint(puzzle, tooWide), /padding/);
  assert.throws(
    () => decodeFingerprint({ ...puzzle, edition: 42 }, tooShort),
    /padding/,
  );
});

test("only the matching edition may supply the fingerprint rules", () => {
  assert.throws(
    () => decodeFingerprint({ ...puzzle, edition: 1 }, threeRows),
    /edition/,
  );
  const unsupported = { ...puzzle, codec: "future" };
  assert.throws(() => decodeFingerprint(unsupported, threeRows), /codec/);
  assert.throws(() => encodeFingerprint(unsupported, eighteen), /codec/);
  for (const edition of [-1, 0.5, 65_025]) {
    assert.throws(
      () => encodeFingerprint({ ...puzzle, edition }, eighteen),
      /edition/,
    );
  }
});

test("only complete rounds ending at the first crossing of 80 may be encoded", () => {
  for (const words of [
    [],
    eighteen.slice(0, -1),
    [short[0], ...eighteen],
    ["EEEEEEEEEEE", ...eighteen],
    [...eighteen, "STEIRAN"],
  ])
    assert.throws(() => encodeFingerprint(puzzle, words), /round/i);
});

test("reject empty, unfinished and already-finished rounds in a fingerprint", () => {
  const unfinished = "⠁⠁⠁⠁⡙⣌⢴⢹⣕⢡⡙⠤⣚⡍⢜⢄⠦⠒⠆⡧⣲";
  const extraAnswer = "⠁⠁⠁⠁⠁⠁⠁⠁⠁⢔⡞⣹⡆⢹⣞⡲⢫⢍⡼⠁⣜⡲⣠⠜⠎⢋⣙⣍";
  for (const block of ["⠁".repeat(21), unfinished, extraAnswer]) {
    assert.throws(() => decodeFingerprint(puzzle, block), /round/i);
  }
});

test("only solutions affect the rank and swapping discoveries preserves totals", () => {
  const withOtherWords = {
    ...puzzle,
    corpus: new Set([...puzzle.corpus, "AAAA", "E", "EBBE"]),
  };
  const swapped = [eighteen[1], eighteen[0], ...eighteen.slice(2)];
  const changed = "⠁⠁⠁⣠⠪⠬⢉⣢⣟⡂⠌⡰⢖⢽⣃⡛⣄⡼⢑⣑⠜";
  assert.equal(encodeFingerprint(withOtherWords, swapped), changed);
  const a = decodeFingerprint(withOtherWords, threeRows);
  const b = decodeFingerprint(withOtherWords, changed);
  assert.deepEqual(
    a.answers.map((answer) => answer.word),
    eighteen,
  );
  assert.deepEqual(
    b.answers.map((answer) => answer.word),
    swapped,
  );
  assert.equal(a.score, b.score);
});

test("the last possible rank uses every solution and the next rank is impossible", () => {
  const words = ["STEIRAN", `${"A".repeat(69)}E`];
  const tiny = { ...puzzle, edition: 256, corpus: new Set(words) };
  // Empty, two singletons, then the two permutations at ranks 3 and 4.
  const prefix = `⠂⠂${"⠁".repeat(18)}`;
  assert.equal(encodeFingerprint(tiny, words), `${prefix}⠅`);
  assert.deepEqual(decodeFingerprint(tiny, `${prefix}⠅`).answers, [
    { word: words[0], points: 10 },
    { word: words[1], points: 70 },
  ]);
  assert.throws(() => decodeFingerprint(tiny, `${prefix}⠆`), /rank/);
});
