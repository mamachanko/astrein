import { hash } from "node:crypto";
import { isIsogram } from "../../rules/round.ts";
import { coverage } from "./coverage.ts";
import type { SpellingEvidence } from "./linguistic.ts";
import type { policy } from "./policy.ts";
import { rateFor } from "./rate.ts";

type Decision = ReturnType<typeof policy>["inclusive"];

function tally() {
  const count = { accepted: 0, provisional: 0, excluded: 0 };
  const excludedByReason: Record<string, number> = {};
  const provisionalByReason: Record<string, number> = {};
  let savedByAlternative = 0;
  let deliberatelyProvisional = 0;
  const losses = {
    common: { count: 0, denominator: 0 },
    veryCommonShort: { count: 0, denominator: 0 },
    isograms: { count: 0, denominator: 0 },
  };

  function add(entry: SpellingEvidence, decision: Decision) {
    const { status, excluded, provisional } = decision;
    count[status]++;
    if (status === "accepted" && excluded.length) savedByAlternative++;
    if (status === "excluded") {
      for (const reason of excluded)
        excludedByReason[reason] = (excludedByReason[reason] ?? 0) + 1;
    }
    if (status === "provisional") {
      for (const reason of provisional)
        provisionalByReason[reason] = (provisionalByReason[reason] ?? 0) + 1;
      if (
        provisional.every(
          (reason) =>
            reason === "pastParticiple" || reason === "presentParticiple",
        )
      )
        deliberatelyProvisional++;
    }
    function consider(group: typeof losses.common) {
      group.denominator++;
      if (status === "excluded") group.count++;
    }
    if (entry.common) consider(losses.common);
    if (entry.veryCommonShort) consider(losses.veryCommonShort);
    if (isIsogram(entry.spelling)) consider(losses.isograms);
  }

  function report(denominator: number) {
    const rate = rateFor(denominator);
    function loss({ count, denominator }: typeof losses.common) {
      return { denominator, ...rateFor(denominator)(count) };
    }
    return {
      partition: {
        accepted: rate(count.accepted),
        provisional: rate(count.provisional),
        excluded: rate(count.excluded),
      },
      savedByAlternative: rate(savedByAlternative),
      excludedByReason,
      provisionalByReason,
      deliberatelyProvisional,
      losses: {
        common: loss(losses.common),
        veryCommonShort: loss(losses.veryCommonShort),
        isograms: loss(losses.isograms),
      },
    };
  }
  return { add, report };
}

export function vocabulary(
  entries: Iterable<{
    entry: SpellingEvidence;
    decisions: ReturnType<typeof policy>;
  }>,
  onDecision: (word: string, decisions: ReturnType<typeof policy>) => void,
) {
  let matches = 0;
  const candidates: string[] = [];
  const removed: string[] = [];
  function membership(words: string[]) {
    return {
      count: words.length,
      spellingsSha256: hash("sha256", JSON.stringify(words.sort())),
    };
  }
  const inclusive = tally();
  const stricter = tally();
  function* measured() {
    for (const { entry, decisions } of entries) {
      if (decisions.nounFamily?.matched) {
        matches++;
        if (decisions.nounFamily.candidate) candidates.push(entry.spelling);
        if (decisions.inclusive.status === "excluded")
          removed.push(entry.spelling);
      }
      onDecision(entry.spelling, decisions);
      inclusive.add(entry, decisions.inclusive);
      stricter.add(entry, decisions.stricter);
      yield entry;
    }
  }
  const summary = coverage(measured());
  const { denominator } = summary;
  return {
    coverage: summary,
    vocabulary: {
      denominator,
      nounFamilies: {
        matches,
        candidates: membership(candidates),
        removed: membership(removed),
      },
      inclusive: {
        bareParticiples: "provisional",
        ...inclusive.report(denominator),
      },
      stricter: {
        bareParticiples: "excluded",
        ...stricter.report(denominator),
      },
    },
  };
}
