import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { gzipSync } from "node:zlib";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

const compare = resolve("tools/corpus/compare.ts");
const generate = resolve("tools/corpus/evidence.ts");
const digest = (data: string | Buffer) => hash("sha256", data);

function example(t: TestContext, morphology: string, entries: unknown[] = []) {
  const corpus = fixture(t, "Füße\nFueße\nTANN\nKLEE\nMOOS\n");
  corpus.write("additions.txt", "FÜẞE\n");
  corpus.refresh();
  corpus.write("familiarity.txt", "FUESSE\n+TANN\n");
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 160,
      minimumVeryCommonShortWords: 5,
      familiaritySha256: digest("FUESSE\n+TANN\n"),
    }),
  );
  return withEvidence(corpus, morphology, entries);
}

test("lookup combines contributing forms and generated readings even when the other dictionary is silent", (t) => {
  const { report } = example(
    t,
    "Füße\nFuß NN,nom,plu\nFUESSE\nfüßen V,1per,sing,pres,ind\n",
  );
  const { lookup, inputs, linguistic } = report("--lookup", "füße");
  const summary = report();
  assert.deepEqual(inputs, summary.inputs);
  assert.deepEqual(linguistic, summary.linguistic);
  assert.equal(lookup.spelling, "FUESSE");
  assert.deepEqual(lookup.forms, [
    { source: "additions.txt", form: "FÜẞE" },
    { source: "example.txt", form: "Füße" },
    { source: "example.txt", form: "Fueße" },
  ]);
  assert.equal(lookup.common, true);
  assert.equal(lookup.veryCommonShort, false);
  assert.deepEqual(lookup.headwords, ["Fuß", "füßen"]);
  assert.deepEqual(
    lookup.readings.map((r: { partOfSpeech: string }) => r.partOfSpeech),
    ["noun", "verb"],
  );
  assert.deepEqual(lookup.readings[0].features, ["nominative", "plural"]);
  assert.equal(lookup.readings[0].kind, "generated");
  assert.equal(lookup.readings[0].source, "morphology");
  assert.deepEqual(lookup.uncertainty, [
    "multipleReadings",
    "multipleHeadwords",
  ]);
});

test("lookup separates lexical entries, inflection senses and tables, even for an unplayable headword", (t) => {
  const { report } = example(t, "Tann\nTann ADJ,pos,<pred>\n", [
    { lang_code: "fr", word: "Tann", pos: "name" },
    { lang_code: "de", word: "Tann", pos: "adj", senses: [{}, {}] },
    {
      lang_code: "de",
      word: "Tann",
      pos: "noun",
      tags: ["form-of"],
      senses: [
        { tags: ["genitive"], form_of: [{ word: "Tan" }] },
        {
          tags: ["nominative", "plural"],
          form_of: [{ word: "Tanne" }, { word: "Tannin" }],
        },
      ],
    },
    {
      lang_code: "de",
      word: "Tan",
      pos: "noun",
      forms: [{ form: "Tann", tags: ["genitive"], source: "Flexion:Tan" }],
    },
  ]);
  const { lookup } = report("--lookup", "Tann");
  assert.equal(lookup.veryCommonShort, true);
  assert.deepEqual(lookup.headwords, ["Tan", "Tann", "Tanne", "Tannin"]);
  assert.deepEqual(
    lookup.readings.map((r: { kind: string }) => r.kind),
    [
      "generated",
      "lexical",
      "inflection",
      "inflection",
      "inflection",
      "paradigm",
    ],
  );
  assert.deepEqual(lookup.readings[2].features, ["form-of", "genitive"]);
  assert.deepEqual(lookup.readings[3].features, [
    "form-of",
    "nominative",
    "plural",
  ]);
  assert.deepEqual(lookup.readings[5].pages, ["Tan", "Flexion:Tan"]);
});

test("only explicit superlatives with am project onto an existing spelling, and a variant is not independent lexical evidence", (t) => {
  const { report } = example(t, "", [
    {
      lang_code: "de",
      word: "kloh",
      pos: "adj",
      forms: [
        { form: "am Klee", tags: ["superlative"] },
        { form: "am Klee", tags: ["comparative"] },
        { form: "Klee", tags: ["variant"] },
      ],
    },
  ]);
  const { lookup } = report("--lookup", "Klee");
  assert.deepEqual(
    lookup.readings.map((r: { kind: string }) => r.kind),
    ["paradigm", "variant"],
  );
  assert.equal(lookup.readings[0].surface, "am Klee");
  assert.deepEqual(lookup.readings[0].features, [
    "am-superlative",
    "superlative",
  ]);
});

test("equivalent participle evidence across dictionaries has one interpretation with both sources traceable", (t) => {
  const { report } = example(t, "Tann\ntun V,ppast\n", [
    {
      lang_code: "de",
      word: "tun",
      pos: "verb",
      forms: [{ form: "Tann", tags: ["participle-2", "perfect"] }],
    },
  ]);
  const { lookup } = report("--lookup", "tann");
  assert.deepEqual(
    lookup.readings.map((r: { features: string[] }) => r.features),
    [["past-participle"], ["past-participle", "perfect"]],
  );
  assert.deepEqual(lookup.uncertainty, []);
});

test("coverage partitions distinct spellings and discloses overlapping ambiguity and headword gaps", (t) => {
  const { report, run, cwd } = example(
    t,
    "Tann\nTanne NN,nom,plu\nTanne NN,dat,plu\nFüße\nFuß NN,nom,plu\n",
    [
      {
        lang_code: "de",
        word: "Fuesse",
        pos: "verb",
        tags: ["form-of"],
        senses: [{ tags: ["imperative"], form_of: [{ word: "füßen" }] }],
      },
      { lang_code: "de", word: "Klee", pos: "unknown", tags: ["form-of"] },
    ],
  );
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(
    result.stdout,
    /TANN|KLEE|Klee|Tann|Fuesse|FUESSE|MOOS|Fuß|füßen|Füße|\d{4}-\d{2}-\d{2}/,
  );
  assert.equal(run().stdout, result.stdout);
  const { coverage, membership, baseline, linguistic } = JSON.parse(
    result.stdout,
  );
  const reference = JSON.parse(
    execFileSync(process.execPath, [compare], { cwd, encoding: "utf8" }),
  );
  assert.deepEqual(membership, reference.membership);
  assert.deepEqual(baseline, reference.baseline);
  assert.match(linguistic.evidenceSha256, /^[a-f0-9]{64}$/);
  assert.equal(coverage.denominator, 4);
  assert.deepEqual(coverage.partition, {
    analysed: { count: 2, percent: 50 },
    unresolvedOnly: { count: 1, percent: 25 },
    missing: { count: 1, percent: 25 },
  });
  assert.deepEqual(coverage.overlapping.multipleReadings, {
    count: 2,
    percent: 50,
  });
  assert.deepEqual(coverage.overlapping.multipleHeadwords, {
    count: 1,
    percent: 25,
  });
  assert.deepEqual(coverage.overlapping.missingHeadword, {
    count: 2,
    percent: 50,
  });
  assert.deepEqual(coverage.overlapping.bothDictionaries, {
    count: 1,
    percent: 25,
  });
  assert.deepEqual(report("--lookup", "MOOS").lookup.uncertainty, [
    "missingEvidence",
    "missingHeadword",
  ]);
  assert.deepEqual(report("--lookup", "KLEE").lookup.uncertainty, [
    "unresolvedReading",
    "missingHeadword",
  ]);
});

test("lookup requires a single known spelling and rejects duplicate options without echoing either request", (t) => {
  const { run } = example(t, "");
  for (const args of [
    ["--lookup", "Tann", "--lookup", "Klee"],
    ["--lookup", "FREMDE"],
    ["--lookup", "KLEE TANN"],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /FREMDE|KLEE|TANN|Klee|Tann/);
  }
});

test("missing, corrupt or stale evidence stops the comparison and lookup without disclosing excerpts", (t) => {
  const { cwd, run } = example(t, "Tann\nTanne NN,nom,plu\n");
  const file = join(cwd, "evidence.gz");
  function fails() {
    for (const args of [[], ["--lookup", "Tann"]]) {
      const result = run(...args);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.equal(result.stderr, "Cannot verify linguistic evidence.\n");
    }
  }
  const bytes = readFileSync(file);
  unlinkSync(file);
  fails();
  writeFileSync(file, gzipSync("Tann 2030-01-01"));
  fails();
  writeFileSync(file, bytes);
  const manifest = join(cwd, "corpus", "linguistic.json");
  const pins = JSON.parse(readFileSync(manifest, "utf8"));
  writeFileSync(
    manifest,
    JSON.stringify({ ...pins, wiktionarySha256: digest("changed") }),
  );
  fails();
});

test("regeneration checks both original archives before writing a snapshot", (t) => {
  const { cwd } = example(t, "");
  for (const [file, input] of [
    ["de.jsonl.gz", "Wiktionary"],
    ["morf_dict.zip", "morphology"],
  ]) {
    const path = join(cwd, file);
    const original = readFileSync(path);
    writeFileSync(path, "Tann 2030-01-01");
    const result = spawnSync(process.execPath, [generate, ".", "new.gz"], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, `Cannot verify ${input} input.\n`);
    assert.throws(() => readFileSync(join(cwd, "new.gz")), { code: "ENOENT" });
    writeFileSync(path, original);
  }
});

test("grammatical evidence qualifies a variant or form reference while a link or register alone does not", (t) => {
  const { report } = example(t, "", [
    {
      lang_code: "de",
      word: "Tan",
      pos: "noun",
      forms: [
        { form: "Tann", tags: ["variant", "nominative", "plural"] },
        { form: "Klee", tags: ["variant"] },
      ],
    },
    {
      lang_code: "de",
      word: "Moos",
      pos: "noun",
      senses: [{ tags: ["archaic", "form-of"], form_of: [{ word: "Mos" }] }],
    },
  ]);
  assert.equal(report("--lookup", "Tann").lookup.analysed, true);
  for (const word of ["Moos", "Klee"])
    assert.equal(report("--lookup", word).lookup.analysed, false);
  assert.equal(report().coverage.partition.unresolvedOnly.count, 2);
});

test("subjunctive I and II of the same verb are distinct readings", (t) => {
  const { report } = example(t, "", [
    {
      lang_code: "de",
      word: "tannen",
      pos: "verb",
      forms: [
        { form: "Tann", tags: ["subjunctive-i"] },
        { form: "Tann", tags: ["subjunctive-ii"] },
      ],
    },
  ]);
  const { lookup } = report("--lookup", "Tann");
  assert.deepEqual(lookup.uncertainty, ["multipleReadings"]);
  assert.deepEqual(lookup.headwords, ["tannen"]);
});
