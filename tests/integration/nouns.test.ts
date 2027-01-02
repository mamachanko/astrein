import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { familyEvidence } from "../evidence-fixture.ts";

function compare(
  t: TestContext,
  words: string[],
  morphology: string,
  wiki: unknown[] = [],
  letterpress: string[] = [],
) {
  return familyEvidence(t, { enz: words, letterpress }, morphology, wiki);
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

function wikiForm(word: string, tags: readonly string[]) {
  return {
    lang_code: "de",
    word,
    pos: "noun",
    forms: [{ form: "Gästen", tags }],
  };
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

test("dictionary spellings match in NFC without rewriting lookup evidence", (t) => {
  for (const wiki of [[], [wikiForm("Gast", ["dative", "plural"])]]) {
    const { lookup } = compare(
      t,
      ["Gast", "Gäste", "Gästen"],
      family("Gast", "Gäste").normalize("NFD"),
      wiki,
    );
    const { inclusive, stricter, readings, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, "excluded");
    assert.deepEqual(stricter, inclusive);
    assert.equal(nounFamily.plural, "Gäste");
    assert.equal(readings[1].surface, "Ga\u0308sten");
    assert.equal(readings[1].headword, "Ga\u0308ste");
  }
});

test("one list must supply the entire family and every source must agree on each original spelling", (t) => {
  const morphology = family("Gast", "Gäste");
  const words = ["Gast", "Gäste", "Gästen"];
  const examples: [string[], string[], string][] = [
    [words.slice(1), [], "incompleteFamily"],
    [words.slice(1), ["Gast"], "splitSources"],
    [words, ["gast"], "ambiguousSpelling"],
    [words, ["Gaeste"], "ambiguousSpelling"],
    [words, ["gaesten"], "ambiguousSpelling"],
    [["Gast", "Gaeste", "Gästen"], [], "mismatchedSpelling"],
  ];
  for (const [enz, letterpress, reason] of examples) {
    const { lookup, report } = compare(t, enz, morphology, [], letterpress);
    const { inclusive, stricter, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, "accepted");
    assert.deepEqual(stricter, inclusive);
    assert.equal(nounFamily.reason, reason);
    assert.equal(nounFamily.candidate, false);
    assert.equal(report().vocabulary.nounFamilies.matches, 0);
  }
  const { lookup } = compare(t, ["Ga\u0308ste"], morphology, [], words);
  assert.equal(lookup("Gästen").inclusive.status, "excluded");
});

test("a weak plural alone cannot replace a playable, capitalized noun family with matching grammatical evidence", (t) => {
  const words = ["Gast", "Gäste", "Gästen"];
  const morphology = family("Gast", "Gäste");
  for (const [from, to, reason] of [
    ["Gast NN,nom,sing", "Gast NN,acc,sing", "missingNominativeSingular"],
    ["Gast NN,nom,plu", "Gist NN,nom,plu", "missingNominativePlural"],
    ["Gast NN,nom,plu", "Gast NN,nom,sing", "missingNominativePlural"],
    ["Gast NN,dat,plu", "Gast NN,acc,plu", "missingDativePlural"],
    ["Gast NN,dat,plu", "Gast NN,dat,sing", "missingDativePlural"],
    ["Gäste NN", "Gaeste NN"],
    ["weak,noGender", "weak"],
    ["weak,noGender", "noGender"],
    ["Gast NN,nom,sing", "Gast NN,nom,sing,roman-numeral"],
  ]) {
    const { lookup } = compare(t, words, morphology.replace(from, to));
    const { inclusive, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, "accepted", to);
    if (reason) assert.equal(nounFamily.reason, reason);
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

test("an unrelated accepted reading cannot supply a rejected nominative", (t) => {
  for (const tag of ["sing", "plu"]) {
    const nominative = `Gast NN,nom,${tag}`;
    const { lookup } = compare(
      t,
      ["Gast", "Gäste", "Gästen"],
      family("Gast", "Gäste").replace(
        nominative,
        `${nominative},roman-numeral\nGist NN,nom,${tag}`,
      ),
    );
    assert.equal(
      lookup(tag === "sing" ? "Gast" : "Gäste").inclusive.status,
      "accepted",
    );
    const { inclusive, stricter } = lookup("Gästen");
    assert.equal(inclusive.status, "accepted", tag);
    assert.deepEqual(stricter, inclusive);
  }
});

test("a discounted plural cannot justify discounting a further plural", (t) => {
  const { lookup, report } = compare(
    t,
    ["Dorf", "Dorfe", "Dorfen", "Dorfenn"],
    family("Dorf", "Dorfe") +
      "Dorfe\nDorfe NN,nom,sing\nDorfenn\nDorfe NN,dat,plu\nDorfen NN,nom,plu,weak,noGender\n",
  );
  assert.equal(lookup("Dorfen").inclusive.status, "excluded");
  const { inclusive, stricter, nounFamily } = lookup("Dorfenn");
  assert.equal(inclusive.status, "accepted");
  assert.deepEqual(stricter, inclusive);
  assert.equal(nounFamily.reason, "missingNominativePlural");
  assert.equal(report().vocabulary.nounFamilies.removed.count, 1);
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
    ["Gast", ["dative", "plural", "singular"], "accepted"],
    ["Gast", ["dative", "plural", "accusative"], "accepted"],
    ["Gast", ["dative", "plural", "nominative"], "accepted"],
    ["Gast", ["dative", "plural", "genitive"], "accepted"],
    ["Gast", ["dative", "plural", "vocative"], "accepted"],
    ["Gast", ["dative", "plural", "ablative"], "accepted"],
  ] as const) {
    const { lookup } = compare(
      t,
      ["Gast", "Gäste", "Gästen"],
      family("Gast", "Gäste"),
      [wikiForm(head, tags)],
    );
    const { inclusive, stricter, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, status);
    assert.deepEqual(stricter, inclusive);
    if (status === "accepted")
      assert.equal(
        nounFamily.reason,
        tags.some((tag) => tag === "nominative")
          ? "acceptedAlternative"
          : "otherWiktionaryEvidence",
      );
  }
});

test("two qualifying nouns sharing a plural protect it in either reading order", (t) => {
  for (const heads of [
    ["Gast", "Gist"],
    ["Gist", "Gast"],
  ]) {
    const { lookup } = compare(
      t,
      ["Gast", "Gist", "Gäste", "Gästen"],
      heads.map((head) => family(head, "Gäste")).join(""),
      [wikiForm("Gast", ["dative", "plural"])],
    );
    const { inclusive, stricter, nounFamily } = lookup("Gästen");
    assert.equal(inclusive.status, "accepted");
    assert.deepEqual(stricter, inclusive);
    assert.equal(nounFamily.reason, "ambiguousHeadword");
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
