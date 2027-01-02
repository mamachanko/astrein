import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

function compare(
  t: TestContext,
  words: string[],
  morphology: string,
  wiki: unknown[] = [],
  letterpress: string[] = [],
) {
  const corpus = fixture(t, words.join("\n"), "enz");
  if (letterpress.length)
    corpus.addSource("letterpress", letterpress.join("\n"));
  corpus.refresh();
  corpus.write("familiarity.txt", "");
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 160,
      minimumVeryCommonShortWords: 5,
      familiaritySha256: hash("sha256", ""),
    }),
  );
  const { report } = withEvidence(corpus, morphology, wiki);
  return { report, lookup: (word: string) => report("--lookup", word).lookup };
}

function family(head: string, plural: string) {
  return `${head}
${head} NN,nom,sing
${plural}
${head} NN,nom,plu
${plural}n
${head} NN,dat,plu
${plural} NN,nom,plu,weak,noGender
`;
}

test("both trims discount the extra generated plural, retaining the nominatives and the original evidence", (t) => {
  const { lookup, report } = compare(
    t,
    [
      "Männerarm",
      "Männerarme",
      "Männerarmen",
      "Edelstein",
      "Edelsteine",
      "Edelsteinen",
      "Gast",
      "Gäste",
      "Gästen",
    ],
    family("Männerarm", "Männerarme") +
      family("Edelstein", "Edelsteine") +
      family("Gast", "Gäste"),
  );
  for (const word of [
    "Männerarm",
    "Männerarme",
    "Edelstein",
    "Edelsteine",
    "Gast",
    "Gäste",
  ]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "accepted");
    assert.deepEqual(stricter, inclusive);
  }
  for (const word of ["Männerarmen", "Edelsteinen", "Gästen"]) {
    const { inclusive, stricter, readings, nounFamily } = lookup(word);
    assert.equal(inclusive.status, "excluded", word);
    assert.deepEqual(stricter, inclusive);
    assert.equal(nounFamily.reason, "generatedPluralOfPlural");
    assert.equal(readings.length, 2);
    assert.equal(readings[1].headword, word.slice(0, -1));
  }
  const { coverage, vocabulary } = report();
  assert.equal(coverage.partition.analysed.count, 9);
  assert.equal(vocabulary.inclusive.partition.excluded.count, 3);
  assert.equal(vocabulary.stricter.partition.excluded.count, 3);
});

test("one list must supply the entire family and every source must agree on each original spelling", (t) => {
  const morphology = family("Gast", "Gäste");
  const words = ["Gast", "Gäste", "Gästen"];
  for (const [enz, letterpress] of [
    [words.slice(1), []],
    [words.slice(1), ["Gast"]],
    [words, ["gast"]],
    [words, ["Gaeste"]],
    [words, ["gaesten"]],
    [["Gast", "Gaeste", "Gästen"], []],
  ]) {
    const { lookup } = compare(t, enz, morphology, [], letterpress);
    assert.equal(
      lookup("Gästen").inclusive.status,
      "accepted",
      JSON.stringify([enz, letterpress]),
    );
  }
  const { lookup } = compare(t, ["Ga\u0308ste"], morphology, [], words);
  assert.equal(lookup("Gästen").inclusive.status, "excluded");
});

test("a weak plural alone cannot replace a playable, capitalized noun family with matching grammatical evidence", (t) => {
  const words = ["Gast", "Gäste", "Gästen"];
  const morphology = family("Gast", "Gäste");
  for (const [from, to] of [
    ["Gast NN,nom,sing", "Gast NN,acc,sing"],
    ["Gast NN,nom,plu", "Gist NN,nom,plu"],
    ["Gast NN,nom,plu", "Gast NN,nom,sing"],
    ["Gast NN,dat,plu", "Gast NN,acc,plu"],
    ["Gast NN,dat,plu", "Gast NN,dat,sing"],
    ["Gäste NN", "Gaeste NN"],
    ["weak,noGender", "weak"],
    ["weak,noGender", "noGender"],
    ["Gast NN,nom,sing", "Gast NN,nom,sing,roman-numeral"],
  ]) {
    const { lookup } = compare(t, words, morphology.replace(from, to));
    assert.equal(lookup("Gästen").inclusive.status, "accepted", to);
  }
  const { lookup } = compare(
    t,
    ["gast", "Gäste", "Gästen"],
    family("gast", "Gäste"),
  );
  assert.equal(lookup("Gästen").inclusive.status, "accepted");
  const lower = compare(
    t,
    ["Gast", "gäste", "gästen"],
    family("Gast", "gäste"),
  );
  assert.equal(lower.lookup("gästen").inclusive.status, "accepted");
});

test("other accepted and unresolved readings protect the spelling in both trims", (t) => {
  for (const [alternative, reason] of [
    ["Gastin NN,nom,plu", "acceptedAlternative"],
    ["gästen V,inf", "acceptedAlternative"],
    ["gästen V", "unresolvedAlternative"],
  ]) {
    const { lookup } = compare(
      t,
      ["Gast", "Gäste", "Gästen"],
      `${family("Gast", "Gäste")}${alternative}\n`,
    );
    const { inclusive, stricter, nounFamily } = lookup("Gästen");
    assert.equal(nounFamily.reason, reason);
    assert.equal(inclusive.status, "accepted");
    assert.deepEqual(stricter, inclusive);
  }
});

test("only Wiktionary evidence confined to the same dative plural permits the inference", (t) => {
  for (const [head, tags, status] of [
    ["Gast", ["dative", "plural"], "excluded"],
    ["Gist", ["dative", "plural"], "accepted"],
    ["Gast", ["accusative", "plural"], "accepted"],
    ["Gast", ["dative", "plural", "genitive"], "accepted"],
  ] as const) {
    const { lookup } = compare(
      t,
      ["Gast", "Gäste", "Gästen"],
      family("Gast", "Gäste"),
      [
        {
          lang_code: "de",
          word: head,
          pos: "noun",
          forms: [{ form: "Gästen", tags }],
        },
      ],
    );
    const { inclusive, stricter, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, status);
    assert.deepEqual(stricter, inclusive);
    if (status === "accepted")
      assert.equal(nounFamily.reason, "otherWiktionaryEvidence");
  }
});

test("the three reviewed exceptions protect only this inference and explain why", (t) => {
  const cases = [
    ["Datenarm", "Datenarme", "separateMeaning", "accepted"],
    ["Vorarm", "Vorarme", "historicalVerb", "accepted"],
    ["Fernstein", "Fernsteine", "unverifiedNounFamily", "provisional"],
  ];
  const { lookup, report } = compare(
    t,
    cases.flatMap(([head, plural]) => [head, plural, `${plural}n`]),
    cases.map(([head, plural]) => family(head, plural)).join(""),
  );
  for (const [, plural, reason, status] of cases) {
    const { inclusive, stricter, nounFamily } = lookup(`${plural}n`);
    assert.equal(nounFamily.reason, reason);
    assert.equal(inclusive.status, status);
    assert.deepEqual(stricter, inclusive);
  }
  assert.equal(report().vocabulary.inclusive.deliberatelyProvisional, 0);
  const oblique = compare(t, ["Vorarmen"], "Vorarmen\nVorarm NN,dat,plu\n");
  assert.equal(oblique.lookup("Vorarmen").inclusive.status, "excluded");
});

test("the comparison fingerprints candidates before review and actual removals separately", (t) => {
  const { report } = compare(
    t,
    ["Gast", "Gäste", "Gästen", "Vorarm", "Vorarme", "Vorarmen"],
    family("Gast", "Gäste") + family("Vorarm", "Vorarme"),
  );
  assert.deepEqual(report().vocabulary.nounFamilies, {
    matches: 2,
    candidates: {
      count: 2,
      spellingsSha256: hash("sha256", '["GAESTEN","VORARMEN"]'),
    },
    removed: { count: 1, spellingsSha256: hash("sha256", '["GAESTEN"]') },
  });
});
