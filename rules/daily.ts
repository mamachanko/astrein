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

function letterMask(word: string) {
  let bits = 0;
  for (const letter of word) bits |= 1 << (letter.charCodeAt(0) - 65);
  return bits;
}

export type Eligibility = {
  settings: {
    minimumCommonPoints: number;
    minimumVeryCommonShortWords: number;
  };
  common: ReadonlySet<string>;
  veryCommonShort: ReadonlySet<string>;
};

function counts() {
  return { points: 0, commonPoints: 0, veryCommonShortWords: 0 };
}

export function buildPool(
  corpus: ReadonlySet<string>,
  eligibility?: Eligibility,
) {
  const minimums = eligibility?.settings;
  const sets = new Set<string>();
  const scores = new Map<number, ReturnType<typeof counts>>();
  for (const word of corpus) {
    if (!/^[A-Z]{4,}$/.test(word)) continue;
    if (isIsogram(word)) sets.add([...word].sort().join(""));
    const mask = letterMask(word);
    const score = scores.get(mask) ?? counts();
    const points = answerPoints(word);
    score.points += points;
    if (eligibility?.common.has(word)) {
      score.commonPoints += points;
      if (word.length <= 5 && eligibility.veryCommonShort.has(word))
        score.veryCommonShortWords++;
    }
    scores.set(mask, score);
  }
  const pool: Board[] = [];
  for (const letters of [...sets].sort()) {
    // All spellings with the same distinct letters qualify together. Visit
    // the 127 nonempty subsets of this board instead of scanning the corpus.
    const board = letterMask(letters);
    const totals = Array.from({ length: 7 }, counts);
    for (let mask = board; mask; mask = (mask - 1) & board) {
      const score = scores.get(mask);
      if (!score) continue;
      for (let i = 0; i < letters.length; i++) {
        if (!(mask & letterMask(letters[i]))) continue;
        totals[i].points += score.points;
        totals[i].commonPoints += score.commonPoints;
        totals[i].veryCommonShortWords += score.veryCommonShortWords;
      }
    }
    for (const [i, total] of totals.entries()) {
      if (total.points < targetScore) continue;
      if (
        minimums &&
        (total.commonPoints < minimums.minimumCommonPoints ||
          total.veryCommonShortWords < minimums.minimumVeryCommonShortWords)
      )
        continue;
      pool.push({ letters, center: letters[i] });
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
export const editionLimitExclusive = 255 ** 2;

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
