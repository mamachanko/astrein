import {
  isIsogram,
  isogramsOf,
  optimalSolution,
  type Round,
  resultAnswers,
} from "../../rules/round.ts";
import {
  type Spielzettel,
  validateSpielzettel,
} from "../../rules/spielzettel.ts";

export type Result = {
  record: Spielzettel;
  date: string;
  score: number;
  answers: ReturnType<typeof resultAnswers>;
  optimal?: ReturnType<typeof optimalSolution>;
  // Results saved before Astrein kept them have none.
  isograms?: readonly string[];
};

const prefix = "astrein.result.";

// Saved beside the record, so a shared Spielzettel stays as small as before.
function savedIsograms({ isograms }: { isograms?: unknown }, letters: string) {
  if (
    Array.isArray(isograms) &&
    isograms.every(
      (word) =>
        typeof word === "string" &&
        isIsogram(word) &&
        [...word].sort().join("") === letters,
    )
  )
    return isograms;
}

export function readResult(date: string): Result | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(prefix + date) ?? "null");
    const result = validateSpielzettel(saved);
    if (result && result.record.date === date) {
      const isograms = savedIsograms(saved, result.record.letters);
      return { ...result, date, isograms };
    }
  } catch {
    // An unreadable day should not hide the rest of the history.
  }
}

export function saveResult(
  date: string,
  round: Round,
  { events, elapsed }: { events: string; elapsed: number | null },
) {
  const saved = readResult(date);
  if (saved) return { result: saved, saved: true };
  const answers = resultAnswers(round);
  const optimal = optimalSolution(round.puzzle);
  const isograms = isogramsOf(round.puzzle);
  const record: Spielzettel = {
    date,
    letters: [...round.puzzle.letters].sort().join(""),
    center: round.puzzle.center,
    answers: answers.map(({ word }) => word),
    details:
      elapsed === null
        ? null
        : { minutes: Math.max(1, Math.round(elapsed / 60000)), events },
    v: 2,
    optimal: optimal.map(({ word }) => word),
  };
  const result: Result = {
    record,
    date,
    score: round.score,
    answers,
    optimal,
    isograms,
  };
  try {
    localStorage.setItem(
      prefix + date,
      JSON.stringify({ ...record, isograms }),
    );
  } catch {
    return { result, saved: false };
  }
  return { result, saved: true };
}

export function savedResults() {
  const results: Result[] = [];
  try {
    for (const key of Object.keys(localStorage).sort().reverse()) {
      if (!key.startsWith(prefix)) continue;
      const result = readResult(key.slice(prefix.length));
      if (result) results.push(result);
    }
  } catch {
    // Storage can be blocked even in a browser with offline play.
  }
  return results;
}
