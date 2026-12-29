import {
  answerPoints,
  isIsogram,
  solutionWords,
  targetScore,
} from "./round.ts";

export type Board = Readonly<{ letters: string; center: string }>;

export function isBoard({ letters, center }: Board) {
  return (
    typeof letters === "string" &&
    /^[A-Z]{7}$/.test(letters) &&
    [...new Set(letters)].sort().join("") === letters &&
    typeof center === "string" &&
    center.length === 1 &&
    letters.includes(center)
  );
}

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

export function eligiblePairs(
  corpus: ReadonlySet<string>,
  eligibility?: Eligibility,
  supportedIsogramSets?: ReadonlySet<string>,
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
    if (supportedIsogramSets && !supportedIsogramSets.has(letters)) continue;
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
  return pool;
}

export function buildPool(
  corpus: ReadonlySet<string>,
  eligibility?: Eligibility,
  supportedIsogramSets?: ReadonlySet<string>,
) {
  const pool = eligiblePairs(corpus, eligibility, supportedIsogramSets);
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

export type PuzzleData = Readonly<{
  corpus: ReadonlySet<string>;
  pool: readonly Board[];
}>;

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

export function drawPuzzle({ corpus, pool }: PuzzleData, date: string) {
  if (!pool.length) throw new Error("No eligible puzzles in pool");
  if (!isPuzzleDate(date)) throw new RangeError("Invalid puzzle date");

  const seed = Number(date.replaceAll("-", ""));
  // Drop the incomplete final block so every pair has the same number of slots.
  const limit = 2 ** 32 - (2 ** 32 % pool.length);
  let attempt = 0;
  let sample: number;
  do {
    sample = mix(seed ^ mix(attempt++));
  } while (sample >= limit);

  const { letters, center } = pool[sample % pool.length];
  const solutions = solutionWords({ letters, center, corpus });
  const points = availablePoints(solutions);
  return { letters, center, date, corpus, solutions, points };
}
