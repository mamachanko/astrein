import type { Board } from "../../rules/daily.ts";
import { targetScore } from "../../rules/round.ts";
import {
  type Corpus,
  type PuzzleStudy,
  pairKey,
  type Solution,
} from "./puzzles.ts";

type Trim = Exclude<Corpus, "baseline">;

function optimum(
  ranked: readonly Solution[],
  skip?: (answer: Solution) => boolean,
) {
  let minimumWords = 0;
  let score = 0;
  let isograms = 0;
  for (const answer of ranked) {
    if (skip?.(answer)) continue;
    minimumWords++;
    score += answer.points;
    if (answer.isogram) isograms++;
    if (score >= targetScore) return { minimumWords, score, isograms };
  }
}

type Finish = NonNullable<ReturnType<typeof optimum>>;

type Loss = "unreachable" | "moreWords" | "lowerScore" | "fewerIsograms";

// Removing answers can only tie or worsen the optimum. Record the first
// deciding criterion, even if a longer finish earns more points.
function loss(best: Finish, remaining: Finish | undefined): Loss | undefined {
  if (!remaining) return "unreachable";
  if (remaining.minimumWords > best.minimumWords) return "moreWords";
  if (remaining.score < best.score) return "lowerScore";
  if (remaining.isograms < best.isograms) return "fewerIsograms";
}

function dependence(losses: (Loss | undefined)[]) {
  const count = (reason: Loss) =>
    rate(losses.filter((item) => item === reason).length, losses.length);
  return {
    worse: rate(losses.filter(Boolean).length, losses.length),
    unreachable: count("unreachable"),
    moreWords: count("moreWords"),
    lowerScore: count("lowerScore"),
    fewerIsograms: count("fewerIsograms"),
  };
}

function rate(count: number, denominator: number) {
  return {
    count,
    percent: denominator
      ? Number(((100 * count) / denominator).toFixed(2))
      : null,
  };
}

function byTrim<T>(corpus: Corpus, assess: (trim: Trim) => T) {
  const trims: Trim[] =
    corpus === "baseline" ? ["inclusive", "stricter"] : [corpus];
  return Object.fromEntries(trims.map((trim) => [trim, assess(trim)] as const));
}

export function finishes(study: PuzzleStudy) {
  function measure(pair: Board, corpus: Corpus) {
    // As in optimalSolution, the best prefix maximizes points, then
    // isograms. Spelling order only chooses an example among exact ties.
    const ranked = study
      .solutions(pair, corpus)
      .sort(
        (a, b) => b.points - a.points || Number(b.isogram) - Number(a.isogram),
      );
    const best = optimum(ranked);
    if (!best) throw new Error("Eligible puzzle cannot reach the target");
    const reliance = byTrim(corpus, (trim) => {
      function without(status: "provisional" | "excluded") {
        return optimum(ranked, (answer) => answer[trim] === status);
      }
      return {
        withoutProvisional: loss(best, without("provisional")),
        withoutExcluded:
          corpus === "baseline" ? loss(best, without("excluded")) : undefined,
      };
    });
    return { best, reliance };
  }

  type Result = ReturnType<typeof measure>;
  const cache = new Map<string, Result>();
  function resultsFor(pairs: readonly Board[], corpus: Corpus) {
    return pairs.map((pair) => {
      const key = corpus + pairKey(pair);
      const cached = cache.get(key);
      if (cached) return cached;
      const result = measure(pair, corpus);
      cache.set(key, result);
      return result;
    });
  }

  function summary(results: Result[], corpus: Corpus) {
    const denominator = results.length;
    function metric(key: keyof Finish) {
      const total = results.reduce((sum, result) => sum + result.best[key], 0);
      return { total, mean: denominator ? total / denominator : null };
    }
    return {
      denominator,
      minimumWords: metric("minimumWords"),
      score: metric("score"),
      isograms: metric("isograms"),
      dependence: byTrim(corpus, (trim) => {
        const losses = results.map((result) => result.reliance[trim]);
        return {
          withoutProvisional: dependence(
            losses.map((item) => item.withoutProvisional),
          ),
          withoutExcluded:
            corpus === "baseline"
              ? dependence(losses.map((item) => item.withoutExcluded))
              : undefined,
        };
      }),
    };
  }

  function changes(before: Result[], after: Result[]) {
    const denominator = before.length;
    function direction(key: keyof Finish) {
      let increased = 0;
      let decreased = 0;
      for (const [i, result] of before.entries()) {
        const delta = after[i].best[key] - result.best[key];
        if (delta > 0) increased++;
        if (delta < 0) decreased++;
      }
      return {
        changed: rate(increased + decreased, denominator),
        increased: rate(increased, denominator),
        decreased: rate(decreased, denominator),
      };
    }
    const any = before.filter(({ best }, i) => {
      const next = after[i].best;
      return (
        best.minimumWords !== next.minimumWords ||
        best.score !== next.score ||
        best.isograms !== next.isograms
      );
    }).length;
    return {
      denominator,
      any: rate(any, denominator),
      minimumWords: direction("minimumWords"),
      score: direction("score"),
      isograms: direction("isograms"),
    };
  }

  return {
    pools: Object.fromEntries(
      study.pools.map(({ name, pairs, corpus }) => [
        name,
        summary(resultsFor(pairs, corpus), corpus),
      ]),
    ),
    comparisons: study.comparisons.map(({ from, to, matched }) => {
      const before = resultsFor(matched, from.corpus);
      const after = resultsFor(matched, to.corpus);
      return {
        from: from.name,
        to: to.name,
        before: summary(before, from.corpus),
        after: summary(after, to.corpus),
        changes: changes(before, after),
      };
    }),
  };
}
