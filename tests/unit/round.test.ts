import assert from "node:assert/strict";
import test from "node:test";
import {
  compareFinishes,
  isogramsOf,
  optimalSolution,
  Round,
  resultAnswers,
} from "../../rules/round.ts";

function roundWith(words: string[]) {
  return new Round({
    letters: "AEHMRST",
    center: "H",
    corpus: new Set(words),
  });
}

test("four letters earn a single point", () => {
  const round = roundWith(["MEHR"]);
  assert.deepEqual(round.submit("MEHR"), { word: "MEHR", points: 1 });
  assert.equal(round.score, 1);
});

test("the score and answers follow discovery order, including repeated letters", () => {
  const words = ["MEHR", "MATHE", "HAMSTER", "THEATER", "HASE"];
  const round = roundWith(words);
  for (const word of words) round.submit(word);
  assert.equal(round.score, 24);
  assert.deepEqual(round.answers, [
    { word: "MEHR", points: 1 },
    { word: "MATHE", points: 5 },
    { word: "HAMSTER", points: 10 },
    { word: "THEATER", points: 7 },
    { word: "HASE", points: 1 },
  ]);
});

test("corrections identify the spelling problem before consulting the corpus", () => {
  const round = roundWith(["MEHR", "TEAM", "HUND"]);
  assert.equal(round.submit("H"), "too-short");
  assert.equal(round.submit("HUND"), "unavailable-letter");
  assert.equal(round.submit("TEAM"), "missing-center");
  assert.equal(round.submit("HHHH"), "unknown");
  assert.deepEqual(round.answers, []);
  assert.equal(round.score, 0);
});

test("only the exact entered spelling scores, once", () => {
  const round = new Round({
    letters: "AEGRSTU",
    center: "U",
    corpus: new Set(["GRUESSE", "GRUSSE"]),
  });
  assert.equal(round.submit("GRÜßE"), "unavailable-letter");
  assert.deepEqual(round.submit("GRUESSE"), { word: "GRUESSE", points: 7 });
  assert.equal(round.submit("GRUESSE"), "duplicate");
  assert.deepEqual(round.submit("GRUSSE"), { word: "GRUSSE", points: 6 });
  assert.equal(round.score, 13);
  assert.equal(round.answers.length, 2);
});

test("the first crossing ends play, even for an arbitrarily long answer", () => {
  for (const [letters, score] of [
    [72, 80],
    [95, 103],
  ]) {
    const longWord = "H".repeat(letters);
    const round = roundWith(["HAMSTERT", longWord, "HASE"]);
    round.submit("HAMSTERT");
    assert.equal(round.finished, false);
    round.submit(longWord);
    assert.equal(round.finished, true);
    assert.equal(round.submit("HASE"), "finished");
    assert.equal(round.score, score);
    assert.equal(round.answers.length, 2);
  }
});

const longWords = [
  "STRASSENRENNEN",
  "WASSERSTRASSE",
  "WESTERNSTARS",
  "RASTSTAETTEN",
];

function puzzleWith(words: string[]) {
  return { letters: "AENRSTW", center: "S", corpus: new Set(words) };
}

test("the shortest finish takes the full 81 points and resolves tied words A–Z", () => {
  const words = [
    ...longWords,
    "WARTENS",
    "WARNEST",
    "STERNWARTE",
    "ENTERTASTE",
    "STRESSTEST",
    "TESTSTART",
    "W".repeat(80),
    "UNAVAILABLES",
  ];
  for (const corpus of [words, words.toReversed()]) {
    const best = optimalSolution(puzzleWith(corpus));
    assert.deepEqual(
      best.map(({ word }) => word),
      [
        "STRASSENRENNEN",
        "WASSERSTRASSE",
        "RASTSTAETTEN",
        "WESTERNSTARS",
        "WARNEST",
        "WARTENS",
        "ENTERTASTE",
      ],
    );
    assert.deepEqual(
      best.map(({ points }) => points),
      [14, 13, 12, 12, 10, 10, 10],
    );
  }
});

function finish(words: string[]) {
  const round = new Round(puzzleWith(words));
  for (const word of words)
    assert.notEqual(typeof round.submit(word), "string");
  assert.ok(round.finished);
  return resultAnswers(round);
}

test("a perfect round can use other words in another order but must match all three measures", () => {
  const best = optimalSolution(
    puzzleWith([
      ...longWords,
      "WARTENS",
      "WARNEST",
      "ENTERTASTE",
      "STERNWARTE",
    ]),
  );
  const different = finish(["STERNWARTE", ...longWords, "WARTENS", "WARNEST"]);
  const exact = finish([...longWords, "WARTENS", "WARNEST", "TESTSTART"]);
  const fewerIsograms = finish([
    ...longWords,
    "WARTENS",
    "STERNWARTE",
    "ENTERTASTE",
  ]);
  const longer = finish([
    "TESTSTART",
    ...longWords,
    "WARTENS",
    "STRASSEN",
    "WARNEST",
  ]);
  assert.equal(compareFinishes(different, best), 0);
  assert.ok(compareFinishes(exact, best) > 0);
  assert.ok(compareFinishes(best, fewerIsograms) < 0);
  assert.ok(compareFinishes(exact, longer) < 0);
});

test("the cutoff favors the isogram over an alphabetically earlier ten-letter word", () => {
  const best = optimalSolution(
    puzzleWith(["S".repeat(70), "ENTERTASTE", "WARTENS", "WARNEST"]),
  );
  assert.deepEqual(best.at(-1), { word: "WARNEST", points: 10, isogram: true });
  assert.equal(best.length, 2);
});

test("an older set needs eight words when the longest word is unavailable", () => {
  const older = puzzleWith([
    ...longWords.slice(1),
    "WARTENS",
    "WARNEST",
    "ENTERTASTE",
    "STERNWARTE",
    "STRESSTEST",
    "TESTSTART",
  ]);
  assert.deepEqual(
    optimalSolution(older).map(({ word }) => word),
    [
      "WASSERSTRASSE",
      "RASTSTAETTEN",
      "WESTERNSTARS",
      "WARNEST",
      "WARTENS",
      "ENTERTASTE",
      "STERNWARTE",
      "STRESSTEST",
    ],
  );
});

test("a puzzle lists every isogram from A to Z", () => {
  assert.deepEqual(
    isogramsOf(puzzleWith([...longWords, "WARTENS", "WASSERN", "WARNEST"])),
    ["WARNEST", "WARTENS"],
  );
});
