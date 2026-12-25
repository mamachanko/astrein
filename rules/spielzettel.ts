import { isPuzzleDate } from "./daily.ts";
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

export function countEvents(events: string) {
  const counts = { shuffles: 0, duplicates: 0, rejected: 0 };
  for (const event of events) {
    if (event === "M") counts.shuffles++;
    if (event === "D") counts.duplicates++;
    if (event === "R") counts.rejected++;
  }
  return counts;
}

function validDetails(details: Spielzettel["details"], words: number) {
  if (details === null) return true;
  if (!Number.isSafeInteger(details?.minutes) || details.minutes < 1)
    return false;
  if ("events" in details) {
    const { events } = details;
    if (
      "counts" in details ||
      typeof events !== "string" ||
      !events.endsWith("A")
    )
      return false;
    let accepted = 0;
    for (const event of events) {
      if (event === "A") accepted++;
      else if (event === "D" && !accepted) return false;
      else if (!"MDR".includes(event)) return false;
    }
    return accepted === words;
  }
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
    typeof letters !== "string" ||
    !/^[A-Z]{7}$/.test(letters) ||
    [...new Set(letters)].sort().join("") !== letters ||
    typeof center !== "string" ||
    center.length !== 1 ||
    !letters.includes(center) ||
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

export const maxSpielzettelBytes = 65536;

export async function readSpielzettel(hash: string) {
  if (hash.length > 4096 + 3 || !/^#z=[A-Za-z0-9_-]+$/.test(hash)) return;
  try {
    const binary = atob(
      hash.slice(3).replaceAll("-", "+").replaceAll("_", "/"),
    );
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const json = new Uint8Array(maxSpielzettelBytes);
    let used = 0;
    for await (const chunk of stream) {
      if (used + chunk.length > json.length) return;
      json.set(chunk, used);
      used += chunk.length;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      json.subarray(0, used),
    );
    return validateSpielzettel(JSON.parse(text));
  } catch {
    // Invalid Base64, gzip, UTF-8 and JSON all mean an unreadable link.
    return;
  }
}
