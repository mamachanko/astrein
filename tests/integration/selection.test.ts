import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { drawPuzzle } from "../../rules/daily.ts";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

const long = "A".repeat(80);

function candidate(t: TestContext, common = "", minimumCommonPoints = 0) {
  const corpus = fixture(t, `ÄBCDFG\nAEBCDFG\nAAEE\nAEEE\n${long}\n`);
  corpus.write("additions.txt", "EAEA\n");
  corpus.refresh();
  corpus.write("familiarity.txt", common);
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints,
      minimumVeryCommonShortWords: 0,
      familiaritySha256: hash("sha256", common),
    }),
  );
  const comparison = withEvidence(
    corpus,
    `AEBCDFG
aeen V,imp
ÄBCDFG
ÄBCDFG NN,nom,plu
AAEE
aaen V,imp
AEEE
aeen V,ppast
`,
    [{ lang_code: "de", word: "EAEA", pos: "unknown" }],
  );
  const { cwd } = corpus;
  comparison.prepareSelection();
  corpus.write("community.txt", "");
  corpus.write("unwanted.txt", "");
  function build() {
    return spawnSync(
      process.execPath,
      [
        "--permission",
        `--allow-fs-read=${resolve("tools")}`,
        `--allow-fs-read=${resolve("rules")}`,
        "--allow-fs-read=corpus",
        "--input-type=module",
        "-e",
        `
        import { verifiedGame } from "${resolve("tools/site.ts")}";
        console.log(verifiedGame());
      `,
      ],
      { cwd, encoding: "utf8" },
    );
  }
  return { corpus, build };
}

test("the offline game keeps an alternative nominative, bare participle and unresolved addition, dropping only the imperative", (t) => {
  const result = candidate(t).build();
  assert.equal(result.status, 0, result.stderr);
  const game = JSON.parse(result.stdout);
  assert.deepEqual(game.corpus, [long, "AEBCDFG", "AEEE", "EAEA"]);
  assert.deepEqual(game.pool, [{ letters: "ABCDEFG", center: "A" }]);
});

test("community words extend solutions after selection without qualifying new puzzles", (t) => {
  const { corpus, build } = candidate(t);
  const original = JSON.parse(build().stdout);
  // AAEE was filtered out. AABB is new. Counting the long word would qualify B.
  const extra = "B".repeat(80);
  corpus.write("community.txt", `${extra}\nAABB\nAAEE\n`);
  const result = build();
  assert.equal(result.status, 0, result.stderr);
  const game = JSON.parse(result.stdout);
  assert.deepEqual(game.pool, original.pool);
  assert.deepEqual(
    game.corpus,
    [...original.corpus, extra, "AABB", "AAEE"].sort(),
  );
  const puzzle = drawPuzzle(
    { pool: game.pool, corpus: new Set<string>(game.corpus) },
    "2030-01-01",
  );
  assert.ok(puzzle.solutions.includes("AAEE"));
  assert.ok(puzzle.solutions.includes("AABB"));
  assert.ok(!puzzle.solutions.includes(extra));
  assert.match(game.notices, /community\.txt.*CC BY-SA 4\.0/s);
  assert.doesNotMatch(original.notices, /community\.txt/);
});

test("unwanted words stop counting while every board stays in the draw", (t) => {
  // AEEE is the only common word. Without it, a new selection would drop the board.
  const { corpus, build } = candidate(t, "AEEE", 1);
  const original = JSON.parse(build().stdout);
  corpus.write("community.txt", "AABB\n");
  corpus.write("unwanted.txt", "EAEA\nAEEE\n");
  const result = build();
  assert.equal(result.status, 0, result.stderr);
  const game = JSON.parse(result.stdout);
  assert.deepEqual(game.pool, original.pool);
  assert.deepEqual(game.corpus, [long, "AABB", "AEBCDFG"]);
  assert.match(game.notices, /unwanted\.txt/);
  assert.doesNotMatch(original.notices, /unwanted\.txt/);
});

test("a removal that leaves a board without an isogram or 80 points fails the build", (t) => {
  const { corpus, build } = candidate(t);
  for (const needed of ["AEBCDFG", long]) {
    corpus.write("unwanted.txt", `${needed}\n`);
    const result = build();
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /unwanted\.txt.*isogram.*80 points/);
    assert.doesNotMatch(result.stderr, /AEBCDFG|ABCDEFG|AAAA/);
  }
  // Another isogram on the same letters keeps the board playable.
  corpus.write("unwanted.txt", "AEBCDFG\n");
  corpus.write("community.txt", "GFEDCBA\n");
  assert.equal(build().status, 0);
});

test("an unwanted word must come from the reviewed selection", (t) => {
  const { corpus, build } = candidate(t);
  corpus.write("community.txt", "AABB\n");
  // Absent, filtered out by the selection, and added by the community.
  for (const outside of ["ABBA", "AAEE", "AABB"]) {
    corpus.write("unwanted.txt", `${outside}\n`);
    const result = build();
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /unwanted\.txt.*community\.txt/);
    assert.doesNotMatch(result.stderr, /ABBA|AAEE|AABB/);
  }
});

const malformed = (word: string) => [
  word,
  `${word}\r\n`,
  `${word}\n\n`,
  `${word} \n`,
  `${word.toLowerCase()}\n`,
  "AA1B\n",
  "ABC\n",
  "ABCDEFGH\n",
  `${word}\n${word}\n`,
];

for (const [file, invalid] of [
  // The selection already contains AEEE.
  ["community.txt", [...malformed("AABB"), "AEEE\n"]],
  ["unwanted.txt", malformed("AEEE")],
] as const) {
  test(`missing, malformed or duplicate entries in ${file} fail without printing their contents`, (t) => {
    const { corpus, build } = candidate(t);
    unlinkSync(resolve(corpus.cwd, "corpus", file));
    function rejects() {
      const result = build();
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.ok(result.stderr.includes(`Cannot verify corpus/${file}`));
      assert.doesNotMatch(result.stderr, /AABB|AEEE|ABCDEFGH/);
    }
    rejects();
    for (const text of invalid) {
      corpus.write(file, text);
      rejects();
    }
  });
}

test("the game build rejects missing, changed or stale selection inputs without exposing excerpts", (t) => {
  const { corpus, build } = candidate(t);
  const path = (name: string) => resolve(corpus.cwd, "corpus", name);
  function rejects() {
    const result = build();
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Cannot verify corpus selection/);
    assert.doesNotMatch(result.stderr, /AEBCDFG|2030-01-01|SyntaxError/);
  }
  const file = path("selection.bin");
  const bytes = readFileSync(file);
  unlinkSync(file);
  rejects();
  for (const damaged of [
    bytes.subarray(0, 1),
    Buffer.from([bytes[0] ^ 1, ...bytes.subarray(1)]),
    Buffer.from([bytes[0], bytes[1] ^ 1]),
    Buffer.from([bytes[0] | 0x80, bytes[1]]),
    Buffer.from([bytes[0], bytes[1] | 0x80]),
    Buffer.concat([bytes, Buffer.from([0])]),
  ]) {
    writeFileSync(file, damaged);
    rejects();
  }
  writeFileSync(file, bytes);
  for (const [name, change] of [
    ["linguistic.json", { evidenceSha256: "0".repeat(64) }],
    ["eligibility.json", { minimumCommonPoints: 1 }],
    ["selection.json", { policySha256: "0".repeat(64) }],
  ] as const) {
    const original = readFileSync(path(name), "utf8");
    corpus.write(name, JSON.stringify({ ...JSON.parse(original), ...change }));
    rejects();
    corpus.write(name, original);
  }
  corpus.write("selection.json", "AEBCDFG 2030-01-01");
  rejects();
});

test("the selected game credits its lists, linguistic checks and familiarity data without publishing readings", (t) => {
  const { corpus, build } = candidate(t);
  const sources = JSON.parse(
    readFileSync(resolve(corpus.cwd, "corpus/sources.json"), "utf8"),
  );
  sources["example.txt"].readings = [{ headword: "private-example" }];
  corpus.write("sources.json", JSON.stringify(sources));
  const result = build();
  assert.equal(result.status, 0, result.stderr);
  const game = JSON.parse(result.stdout);
  assert.deepEqual(game.sources["example.txt"], {
    name: "Example",
    url: "https://example.org/",
    notice: "Written for this test",
  });
  const display = JSON.stringify(game.sources);
  for (const author of [
    "Example",
    "Duygu Altinok",
    "Wiktionary",
    "Tatu Ylonen",
    "Robyn Speer",
    "Marc Brysbaert",
    "OpenSubtitles",
  ]) {
    assert.ok(display.includes(author), author);
    assert.ok(game.notices.includes(author), author);
  }
  assert.match(
    game.notices,
    /https:\/\/creativecommons.org\/licenses\/by-sa\/4.0\//,
  );
  assert.doesNotMatch(
    result.stdout,
    /aeen|evidence.gz|partOfSpeech|headword|private-example|supportedIsogramSets|AAEE/,
  );
});
