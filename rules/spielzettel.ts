import { type Board, isBoard, isPuzzleDate } from "./daily.ts";
import { optimalSolution, resultAnswers, Round, targetScore } from "./round.ts";

export type Spielzettel = Board &
  (
    | { readonly v: 1 }
    | { readonly v: 2; readonly optimal: readonly string[] }
  ) & {
    readonly date: string;
    readonly answers: readonly string[];
    readonly details:
      | null
      | { readonly minutes: number; readonly events: string }
      | {
          readonly minutes: number;
          readonly counts: {
            readonly shuffles: number;
            readonly duplicates: number;
            readonly rejected: number;
          };
        };
  };

export const roundEvent = {
  answer: "A",
  shuffle: "M",
  duplicate: "D",
  rejected: "R",
} as const;

export function validEvents(events: string, words: number, finished: boolean) {
  if (
    typeof events !== "string" ||
    (finished && !events.endsWith(roundEvent.answer))
  )
    return false;
  let accepted = 0;
  for (const event of events) {
    if (event === roundEvent.answer) accepted++;
    else if (event === roundEvent.duplicate) {
      if (!accepted) return false;
    } else if (event !== roundEvent.shuffle && event !== roundEvent.rejected)
      return false;
  }
  return accepted === words;
}

export function countEvents(events: string) {
  const counts = { shuffles: 0, duplicates: 0, rejected: 0 };
  for (const event of events) {
    if (event === roundEvent.shuffle) counts.shuffles++;
    if (event === roundEvent.duplicate) counts.duplicates++;
    if (event === roundEvent.rejected) counts.rejected++;
  }
  return counts;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validDetails(
  details: unknown,
  words: number,
): details is Spielzettel["details"] {
  if (details === null) return true;
  if (
    !isObject(details) ||
    typeof details.minutes !== "number" ||
    !Number.isSafeInteger(details.minutes) ||
    details.minutes < 1
  )
    return false;
  if ("events" in details)
    return (
      !("counts" in details) &&
      typeof details.events === "string" &&
      validEvents(details.events, words, true)
    );
  const { counts } = details;
  return (
    isObject(counts) &&
    (words > 1 || counts.duplicates === 0) &&
    [counts.shuffles, counts.duplicates, counts.rejected].every(
      (count) =>
        typeof count === "number" && Number.isSafeInteger(count) && count >= 0,
    )
  );
}

function isWordList(words: unknown): words is readonly string[] {
  if (!Array.isArray(words) || words.length > targetScore) return false;
  for (const word of words) if (typeof word !== "string") return false;
  return true;
}

function replay(board: Board, words: unknown) {
  if (!isWordList(words)) return;
  // The sender decided dictionary membership. Replay all other rules here.
  const round = new Round({ ...board, corpus: new Set(words) });
  for (const word of words) {
    if (typeof round.submit(word) === "string") return;
  }
  if (round.finished)
    return { words, score: round.score, answers: resultAnswers(round) };
}

export function validateSpielzettel(value: unknown) {
  if (!isObject(value) || (value.v === 1 && "optimal" in value)) return;
  const { v, date, letters, center, details } = value;
  if (
    (v !== 1 && v !== 2) ||
    typeof date !== "string" ||
    !isPuzzleDate(date) ||
    typeof letters !== "string" ||
    typeof center !== "string"
  )
    return;
  const board = { letters, center };
  if (!isBoard(board)) return;
  const played = replay(board, value.answers);
  if (!played || !validDetails(details, played.words.length)) return;
  const base = { date, letters, center, answers: played.words, details };
  const { score, answers } = played;
  if (v === 1)
    return {
      record: { ...base, v } satisfies Spielzettel,
      score,
      answers,
      optimal: undefined,
    };
  const example = replay(board, value.optimal);
  if (!example) return;
  const corpus = new Set([...played.words, ...example.words]);
  const best = optimalSolution({ ...board, corpus });
  if (
    best.length !== example.words.length ||
    best.some(({ word }, i) => word !== example.words[i])
  )
    return;
  const record: Spielzettel = { ...base, v, optimal: example.words };
  return { record, score, answers, optimal: example.answers };
}
