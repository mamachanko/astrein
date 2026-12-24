import { isPuzzleDate } from "../../rules/daily.ts";
import {
  encodeFingerprint,
  fingerprintEdition,
} from "../../rules/fingerprint.ts";
import {
  answerPoints,
  isIsogram,
  resultAnswers,
  type Round,
  targetScore,
} from "../../rules/round.ts";
import { corpusSpelling } from "../../rules/spelling.ts";

export type Result = {
  date: string;
  edition: number;
  score: number;
  answers: ReturnType<typeof resultAnswers>;
  fingerprint: string;
};

const prefix = "astrein.result.";

export function readResult(date: string) {
  try {
    const result: Result | null = JSON.parse(
      localStorage.getItem(prefix + date) ?? "null",
    );
    if (
      !result ||
      date !== result.date ||
      !isPuzzleDate(date) ||
      fingerprintEdition(result.fingerprint) !== result.edition ||
      !Array.isArray(result.answers)
    )
      return;

    // Check the saved round on its own, without today's board or corpus.
    let total = 0;
    const seen = new Set<string>();
    for (const { word, points, isogram } of result.answers) {
      if (
        total >= targetScore ||
        typeof word !== "string" ||
        corpusSpelling(word) !== word ||
        seen.has(word) ||
        points !== answerPoints(word) ||
        isogram !== isIsogram(word)
      )
        return;
      seen.add(word);
      total += points;
    }
    if (total >= targetScore && total === result.score) return result;
  } catch {
    // An unreadable day should not hide the rest of the history.
  }
}

export function saveResult(date: string, edition: number, round: Round) {
  const saved = readResult(date);
  if (saved) return { result: saved, saved: true };
  const answers = resultAnswers(round);
  const result: Result = {
    date,
    edition,
    score: round.score,
    answers,
    fingerprint: encodeFingerprint(
      { ...round.puzzle, edition, codec: "ordered-v1" },
      answers.map(({ word }) => word),
    ),
  };
  try {
    localStorage.setItem(prefix + date, JSON.stringify(result));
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
