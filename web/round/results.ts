import {
  encodeFingerprint,
  fingerprintEdition,
} from "../../rules/fingerprint.ts";
import { resultAnswers, type Round } from "../../rules/round.ts";
import {
  type Spielzettel,
  validateSpielzettel,
} from "../../rules/spielzettel.ts";

type SavedResult = {
  record: Spielzettel;
  edition: number;
  fingerprint: string;
};

export type Result = SavedResult & {
  date: string;
  score: number;
  answers: ReturnType<typeof resultAnswers>;
};

const prefix = "astrein.result.";

export function readResult(date: string): Result | undefined {
  try {
    const saved: SavedResult | null = JSON.parse(
      localStorage.getItem(prefix + date) ?? "null",
    );
    if (!saved || saved.record?.date !== date) return;
    const { edition, fingerprint } = saved;
    if (fingerprintEdition(fingerprint) !== edition) return;
    const result = validateSpielzettel(saved.record);
    if (result) return { ...result, date, edition, fingerprint };
  } catch {
    // An unreadable day should not hide the rest of the history.
  }
}

export function saveResult(
  date: string,
  edition: number,
  round: Round,
  { events, elapsed }: { events: string; elapsed: number | null },
) {
  const saved = readResult(date);
  if (saved) return { result: saved, saved: true };
  const answers = resultAnswers(round);
  const stored: SavedResult = {
    record: {
      v: 1,
      date,
      letters: [...round.puzzle.letters].sort().join(""),
      center: round.puzzle.center,
      answers: answers.map(({ word }) => word),
      details:
        elapsed === null
          ? null
          : { minutes: Math.max(1, Math.round(elapsed / 60000)), events },
    },
    edition,
    fingerprint: encodeFingerprint(
      { ...round.puzzle, edition, codec: "ordered-v1" },
      answers.map(({ word }) => word),
    ),
  };
  const result: Result = { ...stored, date, score: round.score, answers };
  try {
    localStorage.setItem(prefix + date, JSON.stringify(stored));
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
