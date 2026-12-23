import assert from "node:assert/strict";
import test from "node:test";
import { Round } from "../../rules/round.ts";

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
