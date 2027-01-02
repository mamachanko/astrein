import { hasGrammar } from "./grammar.ts";
import type { Reading, SpellingEvidence } from "./linguistic.ts";

export const trialReadings = ["ordinaryNoun", "infinitive", "baseAdjective"];

export function hasSupportedReading({
  accepted,
}: ReturnType<typeof policy>["inclusive"]) {
  return accepted.some((reason) => trialReadings.includes(reason));
}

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
  if (kind === "counterpart" && headword) return;
  const has = (...tags: string[]) => tags.some((tag) => features.includes(tag));
  if (has("roman-numeral") || (partOfSpeech === "num" && has("Roman", "roman")))
    return { category: "excluded", reason: "romanNumeral" };
  // Only an independently listed spelling can stand on its own. Tagged
  // forms follow the grammatical rules below even when marked as variants.
  if (kind === "variant" && !hasGrammar(features)) {
    if (reading.pages?.[0] !== surface) return;
    if (partOfSpeech !== "unknown")
      return { category: "accepted", reason: "spellingVariant" };
  }
  if (partOfSpeech === "unknown")
    return { category: "provisional", reason: "unresolvedReading" };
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
  // An adposition's case describes its complement.
  if (
    !["prep", "postp", "circumposition"].includes(partOfSpeech) &&
    !has("nominative") &&
    has("accusative", "genitive", "dative")
  )
    return { category: "excluded", reason: "obliqueCase" };
  if (kind === "generated" && partOfSpeech === "name")
    return { category: "accepted", reason: "name" };
  if (has("nominative") || kind === "lexical") {
    if (partOfSpeech === "name" || has("proper-noun", "name"))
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

export function policy(entry: SpellingEvidence) {
  const { nounFamily } = entry;
  const original = decideReadings(entry);
  if (!nounFamily || original.inclusive.status !== "accepted")
    return { ...original, nounFamily: undefined };
  if ("reason" in nounFamily)
    return {
      ...original,
      nounFamily: { ...nounFamily, matched: false, candidate: false },
    };
  const { head, plural, generated } = nounFamily;
  const match = { head, plural, matched: true };
  // Test the inclusive decision once for both trims. An uncertain
  // alternative (including a bare participle) stops the inference.
  const readings = entry.readings.filter((r) => r !== generated);
  const remaining = decideReadings({ readings });
  function protect(reason: string, candidate = false) {
    return {
      ...original,
      nounFamily: { ...match, reason, candidate },
    };
  }
  if (remaining.inclusive.status === "accepted")
    return protect("acceptedAlternative");
  if (remaining.inclusive.status === "provisional")
    return protect("unresolvedAlternative");
  if (nounFamily.otherWiktionaryEvidence)
    return protect("otherWiktionaryEvidence");
  // Reviewed exceptions apply only after all other evidence has failed.
  switch (entry.spelling) {
    case "DATENARMEN":
      return protect("separateMeaning", true);
    case "VORARMEN":
      return protect("historicalVerb", true);
    case "FERNSTEINEN": {
      const reason = "unverifiedNounFamily";
      return {
        ...decideReadings(entry, generated),
        nounFamily: { ...match, reason, candidate: true },
      };
    }
  }
  return {
    ...remaining,
    nounFamily: {
      ...match,
      reason: "generatedPluralOfPlural",
      candidate: true,
    },
  };
}

function bareParticiples(readings: Reading[]) {
  return readings.filter(
    (r) => r.partOfSpeech === "verb" && participle(r) && !declined(r),
  );
}

export function acceptedNominatives(
  readings: Reading[],
  number: "singular" | "plural",
) {
  const bare = bareParticiples(readings);
  return readings.filter(
    (r) =>
      r.partOfSpeech === "noun" &&
      r.features.includes("nominative") &&
      r.features.includes(number) &&
      classify(r, bare, readings)?.reason === "ordinaryNoun",
  );
}

function decideReadings(
  {
    readings,
    inferredAdjective,
  }: { readings: Reading[]; inferredAdjective?: string },
  unverified?: Reading,
) {
  const bare = bareParticiples(readings);
  const reasons = {
    accepted: new Set<string>(),
    excluded: new Set<string>(),
    provisional: new Set<string>(),
    participle: new Set<string>(),
  };
  const interpretations: (Classification & { headword: string | null })[] = [];
  for (const reading of readings) {
    const result: Classification | undefined =
      reading === unverified
        ? { category: "provisional", reason: "unverifiedNounFamily" }
        : classify(reading, bare, readings);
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
  if (!readings.length && inferredAdjective) {
    const reason = "inferredAdjectiveEnding";
    reasons.excluded.add(reason);
    interpretations.push({
      category: "excluded",
      reason,
      headword: inferredAdjective,
    });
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
