import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { resolveRelease } from "../../tools/corpus/selection.ts";
import { gameData } from "../../tools/site.ts";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

const long = "A".repeat(80);

function candidate(t: TestContext) {
  const corpus = fixture(t, `ÄBCDFG\nAEBCDFG\nAAEE\nAEEE\n${long}\n`);
  corpus.write("additions.txt", "EAEA\n");
  corpus.refresh();
  corpus.write("familiarity.txt", "");
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 0,
      minimumVeryCommonShortWords: 0,
      familiaritySha256: hash("sha256", ""),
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
  corpus.write(
    "selection.json",
    JSON.stringify(comparison.report().inclusiveSelection),
  );
  const prepared = spawnSync(
    process.execPath,
    [resolve("tools/corpus/select.ts"), "evidence.gz"],
    { cwd, encoding: "utf8" },
  );
  assert.equal(prepared.status, 0, prepared.stderr);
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
        import { gameData } from "${resolve("tools/site.ts")}";
        import { resolveRelease } from "${resolve("tools/corpus/selection.ts")}";
        console.log(JSON.stringify(gameData(resolveRelease())));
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
  const result = candidate(t).build();
  assert.equal(result.status, 0, result.stderr);
  const game = JSON.parse(result.stdout);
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
    /aeen|evidence.gz|partOfSpeech|headword|supportedIsogramSets|AAEE/,
  );
});

// Captured independently from the reviewed comparison at 2f228294.
test("the release candidate reproduces every inclusive spelling and ordered supported pair", () => {
  const game = gameData(resolveRelease());
  const digest = (array: unknown) => hash("sha256", JSON.stringify(array));
  assert.equal(
    digest(game.corpus),
    "d3b3746f9e589e6fd102ca247c4a95d61695f22159205c3d38c06953596558ee",
  );
  assert.equal(
    digest(game.pool),
    "bf28f78746543552e03386d5e13e8f2612c00066c0589a887a4341bd0a644c08",
  );
});
