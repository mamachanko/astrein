import { isIsogram } from "../../rules/round.ts";
import { coverage } from "./coverage.ts";
import type { SpellingEvidence } from "./linguistic.ts";
import { policy } from "./policy.ts";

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
        !provisional.includes("missingEvidence") &&
        !provisional.includes("unresolvedReading")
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
    function rate(count: number, total = denominator) {
      return {
        count,
        percent: total ? Number(((100 * count) / total).toFixed(2)) : null,
      };
    }
    function loss({ count, denominator }: typeof losses.common) {
      return { denominator, ...rate(count, denominator) };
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
  entries: Iterable<SpellingEvidence>,
  onDecision: (word: string, decisions: ReturnType<typeof policy>) => void,
) {
  const inclusive = tally();
  const stricter = tally();
  function* measured() {
    for (const entry of entries) {
      const decisions = policy(entry);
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
