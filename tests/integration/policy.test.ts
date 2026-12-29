import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

function compare(
  t: TestContext,
  words: string[],
  morphology: string,
  entries: unknown[] = [],
  familiarity = "",
) {
  const corpus = fixture(t, `${words.join("\n")}\n`);
  corpus.refresh();
  corpus.write("familiarity.txt", familiarity);
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 160,
      minimumVeryCommonShortWords: 5,
      familiaritySha256: hash("sha256", familiarity),
    }),
  );
  const { report } = withEvidence(corpus, morphology, entries);
  return {
    lookup: (word: string) => report("--lookup", word).lookup,
    report,
  };
}

test("ordinary nominatives survive other cases, while case-only forms are excluded despite variant links", (t) => {
  const { lookup } = compare(
    t,
    ["Gast", "Gäste", "Gastes", "Gästen"],
    `Gast
Gast NN,nom,sing
Gast NN,dat,sing
Gäste
Gast NN,nom,plu
Gastes
Gast NN,gen,sing
Gästen
Gast NN,dat,plu
`,
    [
      {
        lang_code: "de",
        word: "Gast",
        pos: "name",
        forms: [{ form: "Gastes", tags: ["variant"] }],
      },
    ],
  );
  for (const word of ["Gast", "Gäste"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "accepted");
    assert.ok(inclusive.accepted.includes("ordinaryNoun"));
    assert.deepEqual(stricter, inclusive);
  }
  for (const word of ["Gastes", "Gästen"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "excluded");
    assert.deepEqual(inclusive.excluded, ["obliqueCase"]);
    assert.deepEqual(stricter, inclusive);
  }
});

test("one reliable reading saves a spelling across sources, cases and transliteration", (t) => {
  const { lookup } = compare(
    t,
    ["Spiele", "morgens", "Angestellten", "Füße", "Fuesse"],
    `Spiele
spielen V,1per,sing,pres,ind
Spiel NN,nom,plu
morgens
Morgen NN,gen,sing
morgens ADV
Angestellten
angestellt ADJ,pos,dat,plu,weak
Angestellte NN,nom,plu,weak
Fuesse
füßen V,subj
`,
    [
      {
        lang_code: "de",
        word: "Fuß",
        pos: "noun",
        forms: [{ form: "Füße", tags: ["nominative", "plural"] }],
      },
    ],
  );
  for (const [word, allowed, excluded] of [
    ["Spiele", "ordinaryNoun", "conjugation"],
    ["morgens", "adverb", "obliqueCase"],
    ["Angestellten", "ordinaryNoun", "declinedAdjective"],
    ["Füße", "ordinaryNoun", "conjugation"],
  ]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "accepted", word);
    assert.deepEqual(inclusive.accepted, [allowed]);
    assert.deepEqual(inclusive.excluded, [excluded]);
    assert.deepEqual(stricter, inclusive);
  }
});

test("missing and inconclusive readings stay provisional, even alongside an exclusion", (t) => {
  const { lookup } = compare(
    t,
    ["Leere", "Leset", "Lest", "Lese", "Lesen"],
    `Leset
lesen V,imp
Lest
lesen V,2per,plu,pres,ind
Lese
lesen V,subj
Lesen
lesen V,inf
`,
    [
      { lang_code: "de", word: "Leset", pos: "unknown" },
      {
        lang_code: "de",
        word: "Lest",
        pos: "noun",
        senses: [{ form_of: [{ word: "Los" }] }],
      },
      { lang_code: "de", word: "Lesen", pos: "unknown" },
    ],
  );
  for (const word of ["Leere", "Leset", "Lest"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "provisional");
    assert.deepEqual(inclusive.provisional, [
      word === "Leere" ? "missingEvidence" : "unresolvedReading",
    ]);
    assert.deepEqual(stricter, inclusive);
  }
  assert.equal(lookup("Lese").inclusive.status, "excluded");
  assert.equal(lookup("Lesen").stricter.status, "accepted");
});

test("base, comparative and am-superlative readings differ from declined adjectives", (t) => {
  const { lookup } = compare(
    t,
    ["schnell", "schneller", "schnellsten", "schnellstes", "engsten"],
    `schnell
schnell ADJ,pos,<pred>
schneller
schnell ADJ,comp,<adv>
schnell ADJ,pos,nom,sing,masc,strong
schnellsten
schnell ADJ,sup,dat,sing
schnellstes
schnell ADJ,sup,nom,sing,neut,strong
engsten
eng ADJ,sup
`,
    [
      {
        lang_code: "de",
        word: "schnell",
        pos: "adj",
        forms: [{ form: "am schnellsten", tags: ["superlative"] }],
      },
    ],
  );
  for (const [word, reason] of [
    ["schnell", "baseAdjective"],
    ["schneller", "comparative"],
    ["schnellsten", "amSuperlative"],
    ["engsten", "amSuperlative"],
  ]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "accepted", word);
    assert.deepEqual(inclusive.accepted, [reason]);
    assert.deepEqual(stricter, inclusive);
  }
  const { stricter } = lookup("schnellstes");
  assert.equal(stricter.status, "excluded");
  assert.deepEqual(stricter.excluded, ["declinedAdjective"]);
});

test("only bare participles without independent readings move, despite automatic adjectives and nominalisations", (t) => {
  const { lookup } = compare(
    t,
    [
      "gehend",
      "gegangen",
      "gehende",
      "bekannt",
      "spannend",
      "Gefallen",
      "getan",
      "bleibend",
    ],
    `gehend
gehen V,ppres
gehend ADJ,pos,<adv>
gehend ADJ,pos,<pred>
Gehend
Gehend NN,nom,sing,neut
gegangen
gehen V,ppast
gegangen ADJ,pos,<pred>
gehende
gehen V,ppres,nom,sing
bekannt
bekennen V,ppast
bekannt ADJ,pos,<pred>
spannend
spannen V,ppres
spannend ADJ,pos,<adv>
Gefallen
fallen V,ppast
getan
tun V,ppast
bleibend
bleiben V,ppres
`,
    [
      {
        lang_code: "de",
        word: "gehend",
        pos: "verb",
        senses: [{ tags: ["present"], form_of: [{ word: "gehen" }] }],
      },
      {
        lang_code: "de",
        word: "gegangen",
        pos: "verb",
        senses: [{ tags: ["perfect"], form_of: [{ word: "gehen" }] }],
      },
      { lang_code: "de", word: "bekannt", pos: "adj" },
      { lang_code: "de", word: "spannend", pos: "adj" },
      { lang_code: "de", word: "Gefallen", pos: "noun" },
      { lang_code: "de", word: "getan", pos: "unknown" },
      { lang_code: "de", word: "bleibend", pos: "verb", tags: ["form-of"] },
    ],
  );
  for (const [word, reason] of [
    ["gehend", "presentParticiple"],
    ["gegangen", "pastParticiple"],
  ]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "provisional", word);
    assert.deepEqual(inclusive.provisional, [reason]);
    assert.equal(stricter.status, "excluded");
    assert.deepEqual(stricter.excluded, [reason]);
  }
  for (const word of ["bekannt", "spannend", "Gefallen"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "accepted", word);
    assert.equal(stricter.status, "accepted");
  }
  const declined = lookup("gehende");
  assert.equal(declined.inclusive.status, "excluded");
  assert.deepEqual(declined.inclusive.excluded, ["declinedParticiple"]);
  assert.deepEqual(declined.stricter, declined.inclusive);
  for (const word of ["getan", "bleibend"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "provisional");
    assert.equal(stricter.status, "provisional");
  }
});

test("explicit Roman numerals lose only without a legitimate name, abbreviation or other reading", (t) => {
  const { lookup } = compare(
    t,
    ["XIII", "LXIV", "VIII", "DILL", "MILD", "XXVI", "Claus"],
    "MILD\nmild ADJ,pos,<pred>\nClaus\nClaus NNP,nom,sing\n",
    [
      ...["XIII", "LXIV", "VIII"].map((word) => ({
        lang_code: "de",
        word,
        pos: "num",
        tags: ["roman-numeral"],
      })),
      { lang_code: "de", word: "Lxiv", pos: "name" },
      { lang_code: "de", word: "VIII", pos: "abbrev" },
      {
        lang_code: "de",
        word: "Dill",
        pos: "noun",
        tags: ["regional", "rare"],
      },
    ],
  );
  assert.equal(lookup("XIII").inclusive.status, "excluded");
  assert.deepEqual(lookup("XIII").inclusive.excluded, ["romanNumeral"]);
  for (const word of ["LXIV", "VIII", "DILL", "MILD", "Claus"])
    assert.equal(lookup(word).stricter.status, "accepted", word);
  assert.equal(lookup("XXVI").stricter.status, "provisional");
});

test("independent variants and lexical entries survive register labels, but unclear references give no positive support", (t) => {
  const { lookup } = compare(
    t,
    [
      "Thal",
      "Wirtinnen",
      "tagen",
      "einst",
      "trotz",
      "later",
      "Flur",
      "Stadt",
      "Mist",
    ],
    "Wirtinnen\nWirtin NN,nom,plu\neinst\neinst ADV\ntrotz\ntrotz PREP\n",
    [
      {
        lang_code: "de",
        word: "Thal",
        pos: "noun",
        senses: [{ tags: ["obsolete"], alt_of: [{ word: "Tal" }] }],
      },
      { lang_code: "de", word: "tagen", pos: "verb", tags: ["colloquial"] },
      { lang_code: "de", word: "later", pos: "adv", tags: ["form-of"] },
      { lang_code: "de", word: "Flur", pos: "unknown", tags: ["dative"] },
      { lang_code: "de", word: "Stadt", pos: "noun", tags: ["genitive"] },
      {
        lang_code: "de",
        word: "Mist",
        pos: "adj",
        tags: ["superlative", "attributive"],
      },
    ],
  );
  for (const word of ["Thal", "Wirtinnen", "tagen", "einst", "trotz"])
    assert.equal(lookup(word).inclusive.status, "accepted", word);
  for (const word of ["later", "Flur"])
    assert.equal(lookup(word).stricter.status, "provisional", word);
  for (const word of ["Stadt", "Mist"])
    assert.equal(lookup(word).stricter.status, "excluded", word);
});

test("vocabulary reconciles both trims, overlapping reasons, evidence gaps and marginal losses per distinct spelling", (t) => {
  const { report } = compare(
    t,
    [
      "Füße",
      "Fuesse",
      "Klee",
      "Baum",
      "ging",
      "singend",
      "gespart",
      "nimm",
      "Tanne",
    ],
    `Füße
Fuß NN,nom,plu
Fuesse
füßen V,imp
Klee
Klee NN,nom,sing
ging
gehen V,1per,sing,past,ind
singend
singen V,ppres
gespart
sparen V,ppast
nimm
nehmen V,imp
nehmen V,subj
Nimm NN,dat,sing
Tanne
tannen V,ppast
`,
    [{ lang_code: "de", word: "Tanne", pos: "unknown" }],
    "FUESSE\n+GING\nGESPART\n",
  );
  const { baseline, vocabulary } = report();
  assert.equal(baseline.spellings, 8);
  assert.equal(vocabulary.denominator, 8);
  const { inclusive, stricter } = vocabulary;
  assert.deepEqual(inclusive.partition, {
    accepted: { count: 2, percent: 25 },
    provisional: { count: 4, percent: 50 },
    excluded: { count: 2, percent: 25 },
  });
  assert.deepEqual(stricter.partition, {
    accepted: { count: 2, percent: 25 },
    provisional: { count: 2, percent: 25 },
    excluded: { count: 4, percent: 50 },
  });
  assert.deepEqual(inclusive.savedByAlternative, { count: 1, percent: 12.5 });
  assert.deepEqual(inclusive.provisionalByReason, {
    missingEvidence: 1,
    unresolvedReading: 1,
    presentParticiple: 1,
    pastParticiple: 2,
  });
  assert.equal(inclusive.deliberatelyProvisional, 2);
  assert.equal(stricter.deliberatelyProvisional, 0);
  assert.deepEqual(stricter.provisionalByReason, {
    missingEvidence: 1,
    unresolvedReading: 1,
  });
  assert.deepEqual(stricter.excludedByReason, {
    conjugation: 2,
    obliqueCase: 1,
    presentParticiple: 1,
    pastParticiple: 1,
  });
  assert.deepEqual(stricter.losses, {
    common: { denominator: 3, count: 2, percent: 66.67 },
    veryCommonShort: { denominator: 1, count: 1, percent: 100 },
    isograms: { denominator: 1, count: 1, percent: 100 },
  });
  assert.deepEqual(inclusive.losses.isograms, {
    denominator: 1,
    count: 0,
    percent: 0,
  });
});

test("finite verb tables and plural adjective inflections do not add uncertainty to excluded forms", (t) => {
  const { lookup } = compare(
    t,
    [
      "trage",
      "trug",
      "trüge",
      "trügen",
      "bunten",
      "buntes",
      "gehabt",
      "gerannt",
    ],
    `trage
tragen V,pres,ind
trug
tragen V,past
trüge
tragen V,subj
bunten
bunt ADJ,pos,dat,plu
`,
    [
      {
        lang_code: "de",
        word: "tragen",
        pos: "verb",
        forms: [
          { form: "trage", tags: ["present"] },
          { form: "trug", tags: ["past"] },
          { form: "trüge", tags: ["subjunctive-ii"] },
        ],
      },
      { lang_code: "de", word: "trügen", pos: "verb", tags: ["subjunctive"] },
      {
        lang_code: "de",
        word: "bunten",
        pos: "adj",
        senses: [{ tags: ["plural"], form_of: [{ word: "bunt" }] }],
      },
      {
        lang_code: "de",
        word: "buntes",
        pos: "adj",
        tags: ["singular", "positive", "form-of"],
      },
      {
        lang_code: "de",
        word: "haben",
        pos: "verb",
        forms: [{ form: "gehabt", tags: ["participle-2", "perfect"] }],
      },
      {
        lang_code: "de",
        word: "gerannt",
        pos: "verb",
        tags: ["participle", "perfect", "form-of"],
      },
    ],
  );
  for (const word of ["trage", "trug", "trüge", "trügen", "bunten", "buntes"])
    assert.equal(lookup(word).inclusive.status, "excluded", word);
  for (const word of ["gehabt", "gerannt"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "provisional");
    assert.equal(stricter.status, "excluded");
  }
});

test("a mirrored adjective paradigm alone cannot establish a noun, but independent noun evidence corroborates a weak plural", (t) => {
  const { lookup } = compare(
    t,
    ["hellste", "Angestellten", "Wirtinnen", "gehend"],
    `hellste
Hellste NN,nom,plu,noGender,strong
Hellste NN,nom,sing,fem
hell ADJ,sup,nom,plu,noGender,strong
hell ADJ,sup,nom,sing,fem
Angestellten
Angestellte NN,nom,plu,noGender,weak
angestellt ADJ,pos,nom,plu,noGender,weak
Wirtinnen
Wirtin NN,nom,plu,fem
gehend
gehen V,ppres
gehend ADJ,pos,<pred>
Gehend
Gehend NN,nom,sing,neut
`,
    [
      {
        lang_code: "de",
        word: "Angestellten",
        pos: "noun",
        senses: [{ tags: ["plural"], form_of: [{ word: "Angestellte" }] }],
      },
    ],
  );
  const mirrored = lookup("hellste");
  assert.equal(mirrored.inclusive.status, "excluded");
  assert.deepEqual(mirrored.inclusive.excluded, ["declinedAdjective"]);
  assert.equal(lookup("Angestellten").stricter.status, "accepted");
  assert.deepEqual(lookup("Wirtinnen").interpretations, [
    { category: "accepted", reason: "ordinaryNoun", headword: "Wirtin" },
  ]);
  assert.deepEqual(lookup("gehend").interpretations, [
    { category: "participle", reason: "presentParticiple", headword: "gehen" },
  ]);
});

test("only explicit verbal participles vary, even with ambiguous variants or lexicalised participles", (t) => {
  const { lookup, report } = compare(
    t,
    ["gefasst", "verletzt", "spielend", "bleich", "frueh"],
    "gefasst\nfassen V,ppast\nverletzt\nverletzen V,ppast\nfrueh\nfrühen V,imp\n",
    [
      {
        lang_code: "de",
        word: "gefasst",
        pos: "adj",
        tags: ["past-participle"],
      },
      {
        lang_code: "de",
        word: "verletzt",
        pos: "unknown",
        senses: [{ tags: ["obsolete"], alt_of: [{ word: "verlezt" }] }],
      },
      { lang_code: "de", word: "spielend", pos: "verb", tags: ["participle"] },
      {
        lang_code: "de",
        word: "bleich",
        pos: "adj",
        tags: ["form-of", "past-participle"],
      },
      {
        lang_code: "de",
        word: "frueh",
        pos: "adv",
        senses: [{ tags: ["regional"], alt_of: [{ word: "früh" }] }],
      },
    ],
  );
  assert.deepEqual(lookup("gefasst").stricter.accepted, ["baseAdjective"]);
  assert.equal(lookup("frueh").stricter.status, "accepted");
  for (const word of ["verletzt", "spielend", "bleich"])
    assert.equal(lookup(word).stricter.status, "provisional", word);
  assert.deepEqual(report().vocabulary.stricter.losses.common, {
    denominator: 0,
    count: 0,
    percent: null,
  });
});

test("positive grammar on a variant and an independently named homograph survive", (t) => {
  const { lookup } = compare(
    t,
    ["Maße", "Masse", "Rita", "Gefallen", "raten", "charmant"],
    "Maße\nMaß NN,gen,sing\nRita\nRita NNP\ngefallen\nfallen V,ppast\nGefallen\nGefallen NN,nom,sing,masc\nraten\nraten V,inf\ncharmant\ncharmant ADJ,pos,<noinfl>\n",
    [
      {
        lang_code: "de",
        word: "Maß",
        pos: "noun",
        forms: [{ form: "Masse", tags: ["nominative", "plural", "variant"] }],
      },
    ],
  );
  for (const word of ["Maße", "Rita", "Gefallen", "raten", "charmant"])
    assert.equal(lookup(word).stricter.status, "accepted", word);
});

test("two-way gender links preserve source pages without merging independent headwords or losing inflections", (t) => {
  const { lookup } = compare(t, ["Waber", "Waberin", "Waberinnen"], "", [
    {
      lang_code: "de",
      word: "Waber",
      pos: "noun",
      tags: ["masculine"],
      forms: [{ form: "Waberin", tags: ["feminine"], source: "Flexion:Waber" }],
    },
    {
      lang_code: "de",
      word: "Waberin",
      pos: "noun",
      tags: ["feminine"],
      forms: [
        { form: "Waber", tags: ["masculine"] },
        { form: "Waberinnen", tags: ["feminine", "nominative", "plural"] },
      ],
    },
  ]);
  for (const word of ["Waber", "Waberin", "Waberinnen"]) {
    const entry = lookup(word);
    const headword = word === "Waber" ? "Waber" : "Waberin";
    assert.deepEqual(entry.headwords, [headword]);
    assert.deepEqual(entry.interpretations, [
      { category: "accepted", reason: "ordinaryNoun", headword },
    ]);
  }
  assert.ok(
    lookup("Waberin").readings.some(
      (r: { pages: string[] }) => r.pages.join("/") === "Waber/Flexion:Waber",
    ),
  );
});

test("register does not turn a counterpart into an inflection and a link alone leaves the headword open", (t) => {
  const { lookup } = compare(
    t,
    ["Waberin", "Luberin"],
    "Waberin\nWaberin NN,nom,sing,fem\n",
    [
      ...["Waber", "Luber"].map((word) => ({
        lang_code: "de",
        word,
        pos: "noun",
        forms: [{ form: `${word}in`, tags: ["rare", "feminine"] }],
      })),
    ],
  );
  assert.deepEqual(lookup("Waberin").headwords, ["Waberin"]);
  assert.deepEqual(lookup("Waberin").uncertainty, []);
  const alone = lookup("Luberin");
  assert.deepEqual(alone.headwords, []);
  assert.equal(alone.analysed, false);
  assert.equal(alone.inclusive.status, "provisional");
});

test("explicit imperatives and Roman numerals exclude variants in both entries and tables", (t) => {
  const { lookup } = compare(t, ["bimm", "bimmt", "XIII", "XXIV"], "", [
    {
      lang_code: "de",
      word: "bimm",
      pos: "verb",
      senses: [{ tags: ["imperative"], alt_of: [{ word: "bimmen" }] }],
      forms: [{ form: "bimmt", tags: ["imperative", "variant"] }],
    },
    {
      lang_code: "de",
      word: "XIII",
      pos: "num",
      tags: ["roman-numeral", "alternative"],
      forms: [{ form: "XXIV", tags: ["roman-numeral", "variant"] }],
    },
  ]);
  for (const word of ["bimm", "bimmt", "XIII", "XXIV"]) {
    const { inclusive, stricter } = lookup(word);
    assert.equal(inclusive.status, "excluded", word);
    assert.deepEqual(inclusive.excluded, [
      word.startsWith("b") ? "conjugation" : "romanNumeral",
    ]);
    assert.deepEqual(stricter, inclusive);
  }
});

test("an independent preposition governs a case even when its spelling is also a conjugation", (t) => {
  const { lookup } = compare(t, ["trutz"], "trutz\ntrutzen V,imp\n", [
    {
      lang_code: "de",
      word: "trutz",
      pos: "prep",
      tags: ["archaic", "dative"],
    },
  ]);
  const { inclusive, stricter } = lookup("trutz");
  assert.deepEqual(inclusive.accepted, ["otherLexical"]);
  assert.deepEqual(inclusive.excluded, ["conjugation"]);
  assert.equal(inclusive.status, "accepted");
  assert.deepEqual(stricter, inclusive);
});
