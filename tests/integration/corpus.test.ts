import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type TestContext, test } from "node:test";

const command = resolve("tools/corpus/refresh.ts");

function fixture(t: TestContext, example: string) {
  const cwd = mkdtempSync(join(tmpdir(), "astrein-corpus-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const corpus = join(cwd, "corpus");
  mkdirSync(corpus);
  writeFileSync(join(corpus, "example.txt"), example);
  writeFileSync(join(corpus, "additions.txt"), "");
  const output = () => readFileSync(join(corpus, "generated.json"), "utf8");
  const check = () =>
    spawnSync(process.execPath, [command, "--check"], {
      cwd,
      encoding: "utf8",
    });
  return {
    write: (source: string, input: string) =>
      writeFileSync(join(corpus, source), input),
    refresh: () =>
      execFileSync(process.execPath, [command], { cwd, encoding: "utf8" }),
    output,
    words: () => JSON.parse(output()).words,
    check,
    assertCheckFails(diagnostic: RegExp, expectedOutput: string) {
      const result = check();
      assert.equal(result.status, 1);
      assert.match(result.stderr, diagnostic);
      assert.equal(output(), expectedOutput);
    },
  };
}

test("refresh expands German letters, including decomposed umlauts, before sorting A–Z", (t) => {
  const corpus = fixture(t, "Gru\u0308ße\r\nANHÖREN\r\nÄste\r\n");
  corpus.refresh();
  assert.deepEqual(Object.keys(corpus.words()), [
    "AESTE",
    "ANHOEREN",
    "GRUESSE",
  ]);
});

test("eligibility counts expanded letters and allows unlimited repetition", (t) => {
  const corpus = fixture(
    t,
    [
      "äh",
      "Öle",
      "abcdefgh",
      "abcdefga",
      "RATATARATATARATATARATATA",
      "Spa-ß",
      "du da",
      "Café",
      "TEST1",
    ].join("\n"),
  );
  corpus.refresh();
  assert.deepEqual(Object.keys(corpus.words()), [
    "ABCDEFGA",
    "OELE",
    "RATATARATATARATATARATATA",
  ]);
});

test("colliding spellings count once and credit every contributing source once", (t) => {
  const corpus = fixture(t, "Grüße\nGRUESSE\nHase\n");
  corpus.write("additions.txt", "GRÜẞE\nGruesse\nanhören\nabc\n");
  corpus.refresh();
  const words = corpus.words();
  assert.deepEqual(Object.keys(words), ["ANHOEREN", "GRUESSE", "HASE"]);
  assert.deepEqual(words.GRUESSE, ["additions.txt", "example.txt"]);
});

test("refresh reports spelling changes, keeping an addition as another source gains and loses it", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  corpus.write("additions.txt", "Grüße\n");
  assert.equal(corpus.refresh(), "+ GRUESSE\n");
  corpus.write("example.txt", "Hase\nGruesse\n");
  assert.equal(corpus.refresh(), "");
  corpus.write("example.txt", "Teeei\nÄste\n");
  assert.equal(corpus.refresh(), "+ AESTE\n+ TEEEI\n- HASE\n");
  assert.deepEqual(corpus.words(), {
    AESTE: ["example.txt"],
    GRUESSE: ["additions.txt"],
    TEEEI: ["example.txt"],
  });
  const result = corpus.output();
  assert.equal(corpus.refresh(), "");
  assert.equal(corpus.output(), result);
});

test("CI rejects stale output without repairing the checked-in corpus", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  assert.equal(corpus.check().status, 0);
  const stale = corpus.output().replace("HASE", "HAUS");
  corpus.write("generated.json", stale);
  corpus.assertCheckFails(/generated.json/, stale);
});

test("CI detects a changed input checksum even with identical spellings", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  const original = corpus.output();
  corpus.write("example.txt", "HASE\n");
  corpus.assertCheckFails(/checksum/i, original);
  assert.equal(
    JSON.parse(original).sha256["example.txt"],
    "d4d79e5273918cd61fd5caafdd48773dcc03a0a3ab457720c0c4da57460206e8",
  );
});

test("the committed example reproduces its checksums and spelling credits", () => {
  execFileSync(process.execPath, [command, "--check"]);
});
