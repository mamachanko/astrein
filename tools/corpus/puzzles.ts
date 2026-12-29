import {
  type Board,
  type Eligibility,
  eligiblePairs,
} from "../../rules/daily.ts";
import {
  answerPoints,
  isIsogram,
  type ResultAnswer,
  targetScore,
} from "../../rules/round.ts";
import type { policy } from "./policy.ts";

const trialReadings = ["ordinaryNoun", "infinitive", "baseAdjective"];

export function poolTotals(pairs: readonly Board[]) {
  return {
    eligibleLetterSets: new Set(pairs.map(({ letters }) => letters)).size,
    eligiblePairs: pairs.length,
  };
}

export type Corpus = "baseline" | "inclusive" | "stricter";

function scenarios(
  corpus: Corpus,
  pairs: readonly Board[],
  supported: ReadonlySet<string>,
) {
  return [
    { name: corpus, corpus, trial: false, pairs },
    {
      name: `${corpus}Trial`,
      corpus,
      trial: true,
      pairs: pairs.filter(({ letters }) => supported.has(letters)),
    },
  ] as const;
}

type Pool = ReturnType<typeof scenarios>[number];

export function pairKey({ letters, center }: Board) {
  return letters + center;
}

function compare(from: Pool, to: Pool) {
  const keys = new Set(to.pairs.map(pairKey));
  const matched: Board[] = [];
  const lost: Board[] = [];
  for (const pair of from.pairs) {
    if (keys.has(pairKey(pair))) matched.push(pair);
    else lost.push(pair);
  }
  return { from, to, matched, lost };
}

type Decisions = ReturnType<typeof policy>;
export type Solution = ResultAnswer & {
  readonly inclusive: Decisions["inclusive"]["status"];
  readonly stricter: Decisions["stricter"]["status"];
  readonly interpretations: ReadonlyArray<
    Readonly<Decisions["interpretations"][number]>
  >;
};

// The verified corpus has one row per playable spelling. Group by distinct
// letters so each query visits just the 64 subsets containing its center.
function solutionIndex() {
  const groups = new Map<string, Solution[]>();
  function add(word: string, decisions: Decisions) {
    const letters = [...new Set(word)].sort().join("");
    const group = groups.get(letters) ?? [];
    const isogram = isIsogram(word);
    group.push({
      word,
      points: answerPoints(word),
      isogram,
      inclusive: decisions.inclusive.status,
      stricter: decisions.stricter.status,
      interpretations: decisions.interpretations,
    });
    groups.set(letters, group);
    return { letters, isogram };
  }

  function solutions({ letters, center }: Board, corpus: Corpus) {
    let keys = [""];
    for (const letter of letters) {
      const extended = keys.map((key) => key + letter);
      if (letter === center) keys = extended;
      else keys.push(...extended);
    }
    const result: Solution[] = [];
    for (const key of keys) {
      for (const solution of groups.get(key) ?? []) {
        if (corpus === "baseline" || solution[corpus] !== "excluded")
          result.push(solution);
      }
    }
    return result;
  }
  return { add, solutions };
}

// Private inputs for analyses. Trial pools share their corpus's solutions.
// Only aggregate reports may cross the CLI boundary.
export type PuzzleStudy = Readonly<{
  pools: readonly Pool[];
  comparisons: readonly ReturnType<typeof compare>[];
  solutions: (pair: Board, corpus: Corpus) => Solution[];
  eligibility: Eligibility;
  supported: ReadonlySet<string>;
}>;

export function puzzleStudy(
  baseline: readonly Board[],
  eligibility: Eligibility,
) {
  const index = solutionIndex();
  const inclusive = new Set<string>();
  const stricter = new Set<string>();
  const supported = new Set<string>();

  function add(word: string, decisions: Decisions) {
    const { letters, isogram } = index.add(word, decisions);
    // A qualifying reading is accepted by both trims, so support is
    // identical across corpora and independent of familiarity or center.
    if (
      isogram &&
      decisions.inclusive.accepted.some((reason) =>
        trialReadings.includes(reason),
      )
    )
      supported.add(letters);
    if (decisions.inclusive.status !== "excluded") inclusive.add(word);
    if (decisions.stricter.status !== "excluded") stricter.add(word);
  }

  function finish(): PuzzleStudy {
    const [base, baseTrial] = scenarios("baseline", baseline, supported);
    const [first, firstTrial] = scenarios(
      "inclusive",
      eligiblePairs(inclusive, eligibility),
      supported,
    );
    const [second, secondTrial] = scenarios(
      "stricter",
      eligiblePairs(stricter, eligibility),
      supported,
    );
    const pools = [base, first, second, baseTrial, firstTrial, secondTrial];
    const comparisons = [
      compare(base, first),
      compare(base, second),
      compare(first, second),
      compare(baseTrial, firstTrial),
      compare(baseTrial, secondTrial),
      compare(firstTrial, secondTrial),
      compare(base, baseTrial),
      compare(first, firstTrial),
      compare(second, secondTrial),
    ];
    return {
      pools,
      comparisons,
      solutions: index.solutions,
      eligibility,
      supported,
    };
  }
  return { add, finish };
}

function failures(
  { eligibility, solutions, supported }: PuzzleStudy,
  to: Pool,
  lost: readonly Board[],
) {
  const count = {
    noIsogram: 0,
    belowTarget: 0,
    insufficientCommonPoints: 0,
    insufficientVeryCommonShortWords: 0,
    noSupportedIsogram: 0,
  };
  for (const pair of lost) {
    let total = 0;
    let common = 0;
    let short = 0;
    let anyIsogram = false;
    for (const { word, points, isogram } of solutions(pair, to.corpus)) {
      anyIsogram ||= isogram;
      total += points;
      if (eligibility.common.has(word)) {
        common += points;
        if (word.length <= 5 && eligibility.veryCommonShort.has(word)) short++;
      }
    }
    if (!anyIsogram) count.noIsogram++;
    if (total < targetScore) count.belowTarget++;
    if (common < eligibility.settings.minimumCommonPoints)
      count.insufficientCommonPoints++;
    if (short < eligibility.settings.minimumVeryCommonShortWords)
      count.insufficientVeryCommonShortWords++;
    if (to.trial && !supported.has(pair.letters)) count.noSupportedIsogram++;
  }
  return count;
}

export function supply(study: PuzzleStudy) {
  const { pools, comparisons } = study;
  return {
    trial: { supportedIsogram: trialReadings },
    pools: Object.fromEntries(
      pools.map(({ name, pairs }) => [name, poolTotals(pairs)]),
    ),
    comparisons: comparisons.map(({ from, to, matched, lost }) => ({
      from: from.name,
      to: to.name,
      retained: matched.length,
      lost: lost.length,
      gained: to.pairs.length - matched.length,
      overlappingFailures: failures(study, to, lost),
    })),
  };
}
