import { isBoard, isPuzzleDate } from "./daily.ts";
import { resultAnswers, Round, targetScore } from "./round.ts";

export type Spielzettel = {
  readonly v: 1;
  readonly date: string;
  readonly letters: string;
  readonly center: string;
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

function validDetails(details: Spielzettel["details"], words: number) {
  if (details === null) return true;
  if (!Number.isSafeInteger(details?.minutes) || details.minutes < 1)
    return false;
  if ("events" in details)
    return !("counts" in details) && validEvents(details.events, words, true);
  const { counts } = details;
  return (
    counts &&
    (words > 1 || counts.duplicates === 0) &&
    [counts.shuffles, counts.duplicates, counts.rejected].every(
      (count) => Number.isSafeInteger(count) && count >= 0,
    )
  );
}

export function validateSpielzettel(value: unknown) {
  const record = value as Spielzettel;
  if (record?.v !== 1 || !isPuzzleDate(record.date)) return;
  const { letters, center, answers } = record;
  if (
    !isBoard(record) ||
    !Array.isArray(answers) ||
    answers.length > targetScore
  )
    return;
  // The sender decided dictionary membership. Replay all other rules here.
  const round = new Round({ letters, center, corpus: new Set(answers) });
  for (const word of answers) {
    if (typeof word !== "string" || typeof round.submit(word) === "string")
      return;
  }
  if (!round.finished || !validDetails(record.details, answers.length)) return;
  return { record, score: round.score, answers: resultAnswers(round) };
}
