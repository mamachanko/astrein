import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { type TestContext, test } from "node:test";
import { fixture } from "../corpus-fixture.ts";
import { withEvidence } from "../evidence-fixture.ts";

const family = (stem: string) =>
  ["", "e", "em", "en", "er", "es"].map((e) => stem + e);

function example(
  t: TestContext,
  sources: Record<string, string[]>,
  morphology = "",
) {
  const [[first, words], ...others] = Object.entries(sources);
  const corpus = fixture(t, words.join("\n"), first);
  for (const [source, forms] of others)
    corpus.addSource(source, forms.join("\n"));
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
  return withEvidence(corpus, morphology);
}

test("complete families with no readings lose only -em unless reviewed", (t) => {
  const { report } = example(t, {
    enz: [...family("nora"), ...family("zonar")],
  });
  const result = report();
  assert.equal(result.coverage.partition.missing.count, 12);
  for (const trim of [
    result.vocabulary.inclusive,
    result.vocabulary.stricter,
  ]) {
    assert.equal(trim.partition.excluded.count, 6);
    assert.deepEqual(trim.excludedByReason, { inferredAdjectiveEnding: 6 });
    assert.equal(trim.partition.provisional.count, 6);
  }
  for (const [stem, excluded] of [
    ["nora", ["noraem"]],
    ["zonar", ["zonare", "zonarem", "zonaren", "zonarer", "zonares"]],
  ] as const) {
    for (const word of family(stem)) {
      const { lookup } = report("--lookup", word);
      assert.deepEqual(lookup.readings, []);
      const removed = excluded.some((form) => form === word);
      for (const decision of [lookup.inclusive, lookup.stricter]) {
        assert.equal(
          decision.status,
          removed ? "excluded" : "provisional",
          word,
        );
        if (!removed)
          assert.deepEqual(decision.provisional, ["missingEvidence"]);
      }
      if (removed) {
        assert.deepEqual(lookup.interpretations, [
          {
            category: "excluded",
            reason: "inferredAdjectiveEnding",
            headword: stem,
          },
        ]);
      }
    }
  }
});

function expectNoExclusions({ report }: ReturnType<typeof example>) {
  const { vocabulary } = report();
  for (const trim of [vocabulary.inclusive, vocabulary.stricter])
    assert.equal(trim.partition.excluded.count, 0);
}

test("a reading on any member, even an unresolved one, stops inference", (t) => {
  const corpus = example(
    t,
    { enz: [...family("nora"), ...family("zonar")] },
    "noraer\nnora ADJ,comp\nzonare\nzonare XYZ\n",
  );
  expectNoExclusions(corpus);
  const { lookup } = corpus.report("--lookup", "noraer");
  assert.equal(lookup.inclusive.status, "accepted");
});

test("neither split lists nor a missing member establish a family", (t) => {
  const corpus = example(t, {
    enz: [
      ...family("nora").slice(0, -1),
      ...family("zonar").slice(0, -1),
      ...family("rosa").slice(0, -1),
    ],
    letterpress: ["noraes", "zonares"],
    "example.txt": family("lena"),
  });
  expectNoExclusions(corpus);
});

test("an OpenThesaurus entry for one ending protects the entire family", (t) => {
  const corpus = example(t, {
    enz: family("nora"),
    letterpress: family("zonar"),
    openthesaurus: ["noraer (Beispiel);zonaren"],
  });
  expectNoExclusions(corpus);
});

test("capitalization and alternate umlaut spellings protect families, but NFC equivalents agree", (t) => {
  const corpus = example(t, {
    enz: [...family("sanft"), ...family("zonar"), ...family("tön")],
    letterpress: [
      ...family("schön").map((form) => form.normalize("NFD")),
      "Sanfte",
      "Zonar",
      "toene",
      "schön",
    ],
  });
  const { report } = corpus;
  assert.equal(report().vocabulary.inclusive.partition.excluded.count, 1);
  assert.equal(
    report("--lookup", "schönem").lookup.stricter.status,
    "excluded",
  );
});

test("an ending that starts another complete family protects the first family", (t) => {
  const { report } = example(t, {
    enz: [...family("nora"), ...family("zonar")],
    letterpress: [...family("noraem"), ...family("zonarem")],
  });
  // Some forms of zonarem use eight distinct letters, so only noraem can lose -em.
  assert.equal(report().vocabulary.inclusive.partition.excluded.count, 1);
  assert.equal(
    report("--lookup", "noraem").lookup.inclusive.status,
    "provisional",
  );
  assert.equal(
    report("--lookup", "noraemem").lookup.inclusive.status,
    "excluded",
  );
});

test("comparison forms in either full list protect even reviewed families", (t) => {
  // Both -ste forms require eight distinct letters.
  const corpus = example(t, {
    enz: [...family("zonar"), ...family("lena"), "rendapste"],
    letterpress: [...family("rendap"), "zonarste", "lenaere"],
  });
  expectNoExclusions(corpus);
});
