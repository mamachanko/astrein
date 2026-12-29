import type { Reading, SpellingEvidence } from "./linguistic.ts";

type Status = "accepted" | "provisional" | "excluded";
type Classification = { category: Status | "participle"; reason: string };

const otherLexicalParts = new Set([
  "prep",
  "postp",
  "intj",
  "particle",
  "verb-particle",
  "conj",
  "pron",
  "article",
  "ordinal",
  "cardinal",
  "demonstrative",
  "pronominal-adverb",
  "indefinite",
  "possessive",
  "preposition-article",
  "relative",
  "circumposition",
  "interrogative-pronoun",
  "interrogative-adverb",
  "infinitive-marker",
  "num",
  "det",
  "phrase",
]);

function declined({ features }: Reading) {
  return features.some((tag) =>
    [
      "nominative",
      "accusative",
      "genitive",
      "dative",
      "attributive",
      "singular",
      "plural",
      "weak",
      "strong",
      "mixed",
    ].includes(tag),
  );
}

function participle({ features }: Reading) {
  if (features.includes("present-participle")) return "presentParticiple";
  if (features.includes("past-participle")) return "pastParticiple";
}

// Generated noun declensions can repeat an entire adjective paradigm. Require
// the parallel weak/strong noun pattern *and* matching grammatical features.
// An independent nominal reference can corroborate an otherwise weak plural.
function mirrorsAdjective(noun: Reading, readings: Reading[]) {
  if (
    !readings.some(
      (r) =>
        r.kind === "generated" &&
        r.partOfSpeech === "noun" &&
        r.surface === noun.surface &&
        (r.features.includes("weak") || r.features.includes("strong")),
    )
  )
    return false;
  if (
    !readings.some(
      (r) =>
        r.kind === "generated" &&
        r.partOfSpeech === "adj" &&
        r.surface.toLowerCase() === noun.surface.toLowerCase() &&
        noun.features.every((tag) => r.features.includes(tag)),
    )
  )
    return false;
  return !readings.some(
    (r) =>
      r.kind === "inflection" &&
      r.partOfSpeech === "noun" &&
      r.headword === noun.headword &&
      r.surface === noun.surface &&
      r.features.some(
        (tag) =>
          (tag === "plural" || tag === "singular") &&
          noun.features.includes(tag),
      ),
  );
}

function derivedFromParticiple(
  { kind, surface, headword, partOfSpeech, features }: Reading,
  bare: Reading[],
) {
  if (
    kind !== "generated" ||
    !bare.length ||
    headword?.toLowerCase() !== surface.toLowerCase()
  )
    return false;
  const adjective =
    partOfSpeech === "adj" &&
    features.includes("positive") &&
    (features.includes("adverbial") || features.includes("predicative"));
  const nominal =
    partOfSpeech === "noun" &&
    features.includes("singular") &&
    features.includes("neuter");
  return (
    (adjective || nominal) &&
    bare.some((r) => r.surface.toLowerCase() === surface.toLowerCase())
  );
}

function classify(
  reading: Reading,
  bare: Reading[],
  readings: Reading[],
): Classification | undefined {
  const { partOfSpeech, features, kind, surface, headword } = reading;
  const has = (...tags: string[]) => tags.some((tag) => features.includes(tag));
  const oblique = !has("nominative") && has("accusative", "genitive", "dative");
  // A variant in a form table can point to an inflection. Only a separate
  // entry or grammatical tags on the form itself provide another reading.
  if (
    kind === "variant" &&
    !oblique &&
    !has(
      "nominative",
      "infinitive",
      "positive",
      "comparative",
      "am-superlative",
    )
  ) {
    if (reading.pages?.[0] !== surface) return;
    if (partOfSpeech !== "unknown")
      return { category: "accepted", reason: "spellingVariant" };
  }
  if (partOfSpeech === "unknown")
    return { category: "provisional", reason: "unresolvedReading" };
  if (has("roman-numeral") || (partOfSpeech === "num" && has("Roman", "roman")))
    return { category: "excluded", reason: "romanNumeral" };
  if (partOfSpeech === "abbrev" || has("abbreviation", "acronym", "initialism"))
    return { category: "accepted", reason: "abbreviation" };

  const form = participle(reading);
  if (form || has("participle")) {
    if (partOfSpeech !== "noun" && declined(reading))
      return { category: "excluded", reason: "declinedParticiple" };
    if (form && partOfSpeech === "verb")
      return { category: "participle", reason: form };
    if (partOfSpeech === "verb" || kind !== "lexical")
      return { category: "provisional", reason: "unresolvedReading" };
  }

  // Compare original surfaces here. A transliteration collision can be independent.
  if (derivedFromParticiple(reading, bare)) return;
  if (
    kind === "generated" &&
    partOfSpeech === "noun" &&
    mirrorsAdjective(reading, readings)
  )
    return;
  if (partOfSpeech === "verb") {
    if (has("infinitive"))
      return { category: "accepted", reason: "infinitive" };
    if (
      has(
        "indicative",
        "imperative",
        "subjunctive",
        "subjunctive-i",
        "subjunctive-ii",
        "first-person",
        "second-person",
        "third-person",
        "past",
      ) ||
      (kind === "paradigm" && has("present"))
    )
      return { category: "excluded", reason: "conjugation" };
    if (kind === "lexical")
      return { category: "accepted", reason: "infinitive" };
    // A tense-only reference can duplicate a fully tagged table entry.
    if (
      kind === "inflection" &&
      bare.some(
        (r) =>
          r.headword === headword &&
          r.surface === surface &&
          has(participle(r) === "presentParticiple" ? "present" : "perfect"),
      )
    )
      return;
  }

  if (partOfSpeech === "adj") {
    if (declined(reading))
      return { category: "excluded", reason: "declinedAdjective" };
    if (
      has("am-superlative") ||
      (kind === "generated" && features.length === 1 && has("superlative"))
    )
      return { category: "accepted", reason: "amSuperlative" };
    if (has("comparative"))
      return { category: "accepted", reason: "comparative" };
    if (has("positive") || kind === "lexical")
      return { category: "accepted", reason: "baseAdjective" };
  }
  if (oblique) return { category: "excluded", reason: "obliqueCase" };
  if (kind === "generated" && partOfSpeech === "name")
    return { category: "accepted", reason: "name" };
  if (has("nominative") || kind === "lexical") {
    if (partOfSpeech === "name" || has("proper-noun"))
      return { category: "accepted", reason: "name" };
    if (partOfSpeech === "noun")
      return { category: "accepted", reason: "ordinaryNoun" };
  }
  if (kind === "lexical" || kind === "generated") {
    if (partOfSpeech === "adv")
      return { category: "accepted", reason: "adverb" };
    if (otherLexicalParts.has(partOfSpeech))
      return { category: "accepted", reason: "otherLexical" };
  }
  return { category: "provisional", reason: "unresolvedReading" };
}

export function policy({ readings }: SpellingEvidence) {
  const bare = readings.filter(
    (r) => r.partOfSpeech === "verb" && participle(r) && !declined(r),
  );
  const reasons = {
    accepted: new Set<string>(),
    excluded: new Set<string>(),
    provisional: new Set<string>(),
    participle: new Set<string>(),
  };
  const interpretations: (Classification & { headword: string | null })[] = [];
  for (const reading of readings) {
    const result = classify(reading, bare, readings);
    if (!result) continue;
    reasons[result.category].add(result.reason);
    if (
      !interpretations.some(
        (other) =>
          other.reason === result.reason && other.headword === reading.headword,
      )
    )
      interpretations.push({ ...result, headword: reading.headword });
  }
  if (!interpretations.length)
    reasons.provisional.add(
      readings.length ? "unresolvedReading" : "missingEvidence",
    );

  function decide(bareParticiples: "provisional" | "excluded") {
    const provisional = [...reasons.provisional];
    const excluded = [...reasons.excluded];
    (bareParticiples === "excluded" ? excluded : provisional).push(
      ...reasons.participle,
    );
    const status: Status = reasons.accepted.size
      ? "accepted"
      : provisional.length
        ? "provisional"
        : "excluded";
    return { status, accepted: [...reasons.accepted], excluded, provisional };
  }
  return {
    inclusive: decide("provisional"),
    stricter: decide("excluded"),
    interpretations,
  };
}
