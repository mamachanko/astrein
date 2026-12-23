import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { gzipSync } from "node:zlib";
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

function fixture(t: TestContext, example: string, upstream = "example.txt") {
  const cwd = mkdtempSync(join(tmpdir(), "astrein-corpus-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const corpus = join(cwd, "corpus");
  mkdirSync(corpus);
  mkdirSync(join(corpus, "inputs"));
  function write(source: string, input: string) {
    if (source === upstream) {
      writeFileSync(join(corpus, "inputs", `${source}.gz`), gzipSync(input));
      writeFileSync(
        join(corpus, "sources.json"),
        JSON.stringify({
          [source]: {
            name: "Example",
            notice: "Written for this test",
            url: "https://example.org/",
            sha256: hash("sha256", input),
          },
        }),
      );
    } else {
      writeFileSync(join(corpus, source), input);
    }
  }
  write(upstream, example);
  writeFileSync(join(corpus, "additions.txt"), "");
  const output = () => readFileSync(join(corpus, "generated.json"), "utf8");
  const check = () =>
    spawnSync(process.execPath, [command, "--check"], {
      cwd,
      encoding: "utf8",
    });
  return {
    write,
    refresh: () =>
      execFileSync(process.execPath, [command], {
        cwd,
        encoding: "utf8",
        stdio: "pipe",
      }),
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

test("refresh keeps OpenThesaurus words with nested annotations", (t) => {
  const corpus = fixture(t, "Hase (Tier (Wildform));Igel\n", "openthesaurus");
  corpus.refresh();
  assert.deepEqual(corpus.words(), {
    HASE: ["openthesaurus"],
    IGEL: ["openthesaurus"],
  });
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

test("the committed corpus reproduces its checksums and spelling credits", () => {
  execFileSync(process.execPath, [command, "--check"]);
});

test("the release corpus credits each verified word list and maintained additions", () => {
  const { words, sha256 } = JSON.parse(
    readFileSync("corpus/generated.json", "utf8"),
  );
  assert.equal(
    sha256.enz,
    "20095928ca70974fb5d86e44f10181cee16e2831b0d4b1a4ddd12c261aebc5e9",
  );
  assert.equal(
    sha256.letterpress,
    "652d2868dc8bf7d6d585e7cb5d36b6c95c4453f62e6d4839ea2f07b800fc4ccb",
  );
  assert.equal(
    sha256.openthesaurus,
    "583725b95dd11f1c349fd734d58ab6f4b28c9057448dd0b695930efa508ae4cf",
  );
  assert.deepEqual(words.GRUESSE, [
    "additions.txt",
    "enz",
    "letterpress",
    "openthesaurus",
  ]);
  assert.deepEqual(words.DILAPIDAT, ["openthesaurus"]);
  assert.ok(Object.keys(words).length >= 325660);
  for (const word of [
    "ANHOEREN",
    "WASSERSTRASSEN",
    "KOECHINNEN",
    "FAHRRADFAHRER",
    "STERNWARTE",
    "GESPIELT",
    "BERLINER",
  ]) {
    assert.ok(words[word], word);
  }
});

test("refresh refuses to accept a changed external input without its reviewed checksum", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  const previous = corpus.output();
  corpus.write(
    "sources.json",
    JSON.stringify({ "example.txt": { sha256: "0".repeat(64) } }),
  );
  corpus.assertCheckFails(/example.txt.*checksum/i, previous);
  assert.throws(() => corpus.refresh(), /example.txt.*checksum/i);
  assert.equal(corpus.output(), previous);
});

test("the edition notices preserve attribution and keep the original licenses distinct", () => {
  const credits = readFileSync("corpus/CREDITS.txt", "utf8");
  assert.match(credits, /CC BY-SA 4\.0/);
  assert.match(
    credits,
    /https:\/\/creativecommons.org\/licenses\/by-sa\/4\.0\//,
  );
  assert.match(credits, /Markus Enzenberger/);
  assert.match(credits, /Loren Brichter/);
  assert.match(credits, /Jan Schreiber/);
  assert.match(credits, /CC0 1\.0/);
  assert.match(credits, /Copyright \(C\) 2003-2025 Daniel Naber/);
  assert.match(credits, /https:\/\/www.openthesaurus.de/);
  assert.match(credits, /ohne Gewähr/);
  assert.match(credits, /additions.txt/);
  assert.equal(
    hash("sha256", readFileSync("corpus/inputs/OpenThesaurus-LICENSE.txt")),
    "fd28677eb778dba20621057ee59119538fcb73a03ee0b30bb37da57a60ca16e5",
  );
});

test("CI detects a stale edition notice even with identical spelling credits", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  const previous = corpus.output();
  corpus.write("CREDITS.txt", "Outdated attribution\n");
  corpus.assertCheckFails(/CREDITS.txt/, previous);
});

test("refresh cannot publish a source without an attribution notice", (t) => {
  const corpus = fixture(t, "Hase\n");
  corpus.refresh();
  const previous = corpus.output();
  corpus.write(
    "sources.json",
    JSON.stringify({
      "example.txt": {
        sha256: hash("sha256", "Hase\n"),
        name: "Example",
        url: "https://example.org/",
      },
    }),
  );
  assert.throws(() => corpus.refresh(), /example.txt.*notice/i);
  assert.equal(corpus.output(), previous);
});
