import type { Board } from "../../rules/daily.ts";
import { targetScore } from "../../rules/round.ts";
import {
  type Corpus,
  type PuzzleStudy,
  pairKey,
  type Solution,
} from "./puzzles.ts";

function form({ points, isogram, interpretations }: Solution) {
  const heads = new Set<string>();
  let missing = interpretations.length === 0;
  for (const { headword } of interpretations) {
    if (headword) heads.add(headword);
    else missing = true;
  }
  return { points, isogram, heads: [...heads], missing };
}

type Form = ReturnType<typeof form>;

// Try the highest scoring distinct forms of each headword. A gap can
// complete a possible win, but never proves a particular headword won.
function singleHeadword(forms: Form[], minimum: number) {
  // gaps[k] is the most that k distinct unknown forms could contribute.
  const gaps = [0];
  for (const { missing, points } of forms) {
    if (missing) gaps.push(gaps[gaps.length - 1] + points);
    if (gaps.length > minimum) break;
  }

  function wins(allowUncertain: boolean) {
    if (allowUncertain && gaps[minimum] >= targetScore) return true;
    const groups = new Map<string, { count: number; score: number }>();
    for (const { heads, points, missing } of forms) {
      if (missing || (!allowUncertain && heads.length > 1)) continue;
      for (const head of heads) {
        const group = groups.get(head) ?? { count: 0, score: 0 };
        if (group.count === minimum) continue;
        group.count++;
        group.score += points;
        groups.set(head, group);
        const extra = allowUncertain ? (gaps[minimum - group.count] ?? 0) : 0;
        if (group.score + extra >= targetScore) return true;
      }
    }
    return false;
  }
  if (wins(false)) return "demonstrated";
  return wins(true) ? "uncertain" : "impossible";
}

function rank(a: Form, b: Form) {
  return b.points - a.points || Number(b.isogram) - Number(a.isogram);
}

function couldExceedTwo(forms: Form[]) {
  const count = new Map<string, number>();
  let missing = 0;
  let largest = 0;
  for (const form of forms) {
    if (form.missing) {
      missing++;
      continue;
    }
    for (const head of form.heads) {
      const total = (count.get(head) ?? 0) + 1;
      count.set(head, total);
      largest = Math.max(largest, total);
    }
  }
  return largest + missing > 2;
}

// Try both places per headword, moving previously placed answers to
// alternative headwords when necessary. A gap could have its own headword.
function possibleVariety(forms: Form[], minimum: number) {
  const assigned = new Map<string, Form[]>();
  function place(form: Form, seen: Set<string>): boolean {
    if (form.missing) return true;
    for (const head of form.heads) {
      if (seen.has(head)) continue;
      seen.add(head);
      const slots = assigned.get(head) ?? [];
      if (slots.length < 2) {
        slots.push(form);
        assigned.set(head, slots);
        return true;
      }
      const index = slots.findIndex((other) => place(other, seen));
      if (index >= 0) {
        slots[index] = form;
        return true;
      }
    }
    return false;
  }
  let used = 0;
  for (const form of forms) {
    // A skipped answer can only be replaced by an exact tie.
    if (rank(form, forms[used]) !== 0) break;
    if (place(form, new Set()) && ++used === minimum) return true;
  }
  return false;
}

// An assignment can leave too few usable answers only by putting three
// or more under some headword. Move every compatible answer there: this
// still contributes two places and cannot increase the remaining capacity.
function canFallShort(forms: Form[], needed: number): boolean {
  if (forms.length < needed) return true;
  if (needed <= 2) return false;
  const heads = new Set(forms.flatMap((form) => form.heads));
  if (!heads.size) return true;
  for (const head of heads) {
    const rest = forms.filter(
      (form) => !form.missing && !form.heads.includes(head),
    );
    if (forms.length - rest.length > 2 && canFallShort(rest, needed - 2))
      return true;
  }
  return false;
}

function variedOptimum(forms: Form[], minimum: number) {
  if (!couldExceedTwo(forms.slice(0, minimum))) return "demonstrated";
  if (!possibleVariety(forms, minimum)) return "impossible";
  const cutoff = forms[minimum - 1];
  // Every better answer is mandatory. Only answers tied with the last
  // on both points and isogram status can replace one another.
  const mandatory = forms.filter((form) => rank(form, cutoff) < 0);

  if (couldExceedTwo(mandatory) || canFallShort(forms, minimum))
    return "uncertain";
  return "demonstrated";
}

function analyze(forms: Form[]) {
  forms.sort(rank);
  let score = 0;
  let minimum = 0;
  while (score < targetScore) score += forms[minimum++].points;
  const cutoff = forms[minimum - 1];
  // A lower-scoring form would fall short even with the best other answers.
  const threshold = targetScore - (score - cutoff.points);
  const candidates = forms.filter((f) => rank(f, cutoff) <= 0);
  return {
    singleHeadword: singleHeadword(
      forms.filter((f) => f.points >= threshold),
      minimum,
    ),
    variedOptimum: variedOptimum(candidates, minimum),
    optimalCandidates: {
      ambiguousHeadword: candidates.some((f) => f.heads.length > 1),
      missingHeadword: candidates.some((f) => f.missing),
    },
    ambiguousHeadword: forms.some((f) => f.heads.length > 1),
    missingHeadword: forms.some((f) => f.missing),
  } as const;
}

type Assessment = ReturnType<typeof analyze>;
type Question = "singleHeadword" | "variedOptimum";

function transitions(
  before: Assessment[],
  after: Assessment[],
  question: Question,
) {
  const counts = () => ({ demonstrated: 0, impossible: 0, uncertain: 0 });
  const table = {
    demonstrated: counts(),
    impossible: counts(),
    uncertain: counts(),
  };
  for (const [i, row] of before.entries())
    table[row[question]][after[i][question]]++;
  return table;
}

export function families(study: PuzzleStudy) {
  const bySolution = new Map<Solution, Form>();
  function describe(solution: Solution) {
    let result = bySolution.get(solution);
    if (!result) {
      result = form(solution);
      bySolution.set(solution, result);
    }
    return result;
  }

  const cache = new Map<string, Assessment>();
  function resultsFor(pairs: readonly Board[], corpus: Corpus) {
    return pairs.map((pair) => {
      const key = corpus + pairKey(pair);
      let row = cache.get(key);
      if (!row) {
        row = analyze(study.solutions(pair, corpus).map(describe));
        cache.set(key, row);
      }
      return row;
    });
  }

  function summary(rows: Assessment[]) {
    const denominator = rows.length;
    function rate(count: number) {
      return {
        count,
        percent: denominator
          ? Number(((100 * count) / denominator).toFixed(2))
          : null,
      };
    }
    function outcomes(metric: Question) {
      return {
        demonstrated: rate(
          rows.filter((row) => row[metric] === "demonstrated").length,
        ),
        impossible: rate(
          rows.filter((row) => row[metric] === "impossible").length,
        ),
        uncertain: rate(
          rows.filter((row) => row[metric] === "uncertain").length,
        ),
      };
    }
    return {
      denominator,
      ambiguousHeadword: rate(
        rows.filter((row) => row.ambiguousHeadword).length,
      ),
      missingHeadword: rate(rows.filter((row) => row.missingHeadword).length),
      optimalCandidates: {
        ambiguousHeadword: rate(
          rows.filter((row) => row.optimalCandidates.ambiguousHeadword).length,
        ),
        missingHeadword: rate(
          rows.filter((row) => row.optimalCandidates.missingHeadword).length,
        ),
      },
      singleHeadword: outcomes("singleHeadword"),
      variedOptimum: outcomes("variedOptimum"),
    };
  }
  return {
    pools: Object.fromEntries(
      study.pools.map(({ name, pairs, corpus }) => [
        name,
        summary(resultsFor(pairs, corpus)),
      ]),
    ),
    comparisons: study.comparisons.map(({ from, to, matched }) => {
      const before = resultsFor(matched, from.corpus);
      const after = resultsFor(matched, to.corpus);
      return {
        from: from.name,
        to: to.name,
        before: summary(before),
        after: summary(after),
        transitions: {
          singleHeadword: transitions(before, after, "singleHeadword"),
          variedOptimum: transitions(before, after, "variedOptimum"),
        },
      };
    }),
  };
}
