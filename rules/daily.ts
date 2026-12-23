import {
  answerPoints,
  isIsogram,
  solutionWords,
  targetScore,
} from "./round.ts";

type Board = Readonly<{ letters: string; center: string }>;

export function availablePoints(solutions: readonly string[]) {
  return solutions.reduce((sum, word) => sum + answerPoints(word), 0);
}

export function buildPool(corpus: ReadonlySet<string>) {
  const sets = new Set<string>();
  for (const word of corpus) {
    if (isIsogram(word) && /^[A-Z]+$/.test(word))
      sets.add([...word].sort().join(""));
  }
  const pool: Board[] = [];
  for (const letters of [...sets].sort()) {
    for (const center of letters) {
      const solutions = solutionWords({ letters, center, corpus });
      if (availablePoints(solutions) >= targetScore)
        pool.push({ letters, center });
    }
  }
  if (!pool.length) throw new Error("No eligible puzzles in corpus");
  return pool;
}

const berlin = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function berlinDate(instant: Date) {
  const parts = Object.fromEntries(
    berlin.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`;
}

export type DrawEdition = Readonly<{
  edition: number;
  draw: string;
  corpus: ReadonlySet<string>;
  pool: readonly Board[];
}>;

// Two base-255 fingerprint cells encode editions from 0 up to this limit.
const editionLimitExclusive = 255 ** 2;

export function isEditionNumber(edition: number) {
  return (
    Number.isInteger(edition) && edition >= 0 && edition < editionLimitExclusive
  );
}

export function isPuzzleDate(date: string) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const parsed = new Date(date);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

// MurmurHash3's fmix32 finalizer, using unsigned 32-bit arithmetic.
function mix(value: number) {
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return (value ^ (value >>> 16)) >>> 0;
}

export function drawPuzzle(
  { edition, draw, corpus, pool }: DrawEdition,
  date: string,
) {
  if (draw !== "fmix32-v1") throw new Error("Unsupported draw rule");
  if (!pool.length) throw new Error("No eligible puzzles in edition");

  if (!isEditionNumber(edition)) throw new RangeError("Invalid edition");
  if (!isPuzzleDate(date)) throw new RangeError("Invalid puzzle date");

  const seed =
    Number(date.replaceAll("-", "")) + Math.imul(edition, 0x9e3779b9);
  // Drop the incomplete final block so every pair has the same number of slots.
  const limit = 2 ** 32 - (2 ** 32 % pool.length);
  let attempt = 0;
  let sample: number;
  do {
    sample = mix(seed ^ mix(attempt++));
  } while (sample >= limit);

  const board = pool[sample % pool.length];
  const solutions = solutionWords({ ...board, corpus });
  const points = availablePoints(solutions);
  return { ...board, edition, date, corpus, solutions, points };
}
