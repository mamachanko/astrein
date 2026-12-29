export type Puzzle = Readonly<{
  letters: string;
  center: string;
  corpus: ReadonlySet<string>;
}>;

export type Answer = Readonly<{ word: string; points: number }>;

export function isIsogram(word: string) {
  return word.length === 7 && new Set(word).size === 7;
}

export type ResultAnswer = Answer & { readonly isogram: boolean };

export function resultAnswers(round: Round): ResultAnswer[] {
  return round.answers.map((answer) => ({
    ...answer,
    isogram: isIsogram(answer.word),
  }));
}

export function countIsograms(answers: readonly { isogram: boolean }[]) {
  return answers.filter((answer) => answer.isogram).length;
}

export const targetScore = 80;
export const minimumWordLength = 4;

export function answerPoints(word: string) {
  return word.length === 4 ? 1 : isIsogram(word) ? 10 : word.length;
}

function spellingProblem({ letters, center }: Puzzle, word: string) {
  if (word.length < minimumWordLength) return "too-short";
  for (const letter of word) {
    if (!letters.includes(letter)) return "unavailable-letter";
  }
  if (!word.includes(center)) return "missing-center";
}

export function solutionWords(puzzle: Puzzle) {
  const words: string[] = [];
  for (const word of puzzle.corpus) {
    if (!spellingProblem(puzzle, word)) words.push(word);
  }
  return words.sort();
}

export function isogramsOf(puzzle: Puzzle) {
  return solutionWords(puzzle).filter(isIsogram);
}

export class Round {
  readonly puzzle: Puzzle;
  #answers: Answer[] = [];

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
  }

  get score() {
    return totalScore(this.#answers);
  }

  get answers(): readonly Answer[] {
    return this.#answers.slice();
  }

  get finished() {
    return this.score >= targetScore;
  }

  submit(word: string) {
    if (this.finished) return "finished";
    const problem = spellingProblem(this.puzzle, word);
    if (problem) return problem;
    if (this.#answers.some((answer) => answer.word === word))
      return "duplicate";
    if (!this.puzzle.corpus.has(word)) return "unknown";

    const points = answerPoints(word);
    const answer = Object.freeze({ word, points });
    this.#answers.push(answer);
    return answer;
  }
}

type RankedAnswer = Pick<ResultAnswer, "points" | "isogram">;

export function compareAnswers(a: RankedAnswer, b: RankedAnswer) {
  return b.points - a.points || Number(b.isogram) - Number(a.isogram);
}

export function optimalSolution(puzzle: Puzzle) {
  // At every length the highest-scoring prefix earns the most possible
  // points. Stable sorting keeps solutionWords' A–Z order for equal choices.
  const ranked = solutionWords(puzzle)
    .map((word) => ({
      word,
      points: answerPoints(word),
      isogram: isIsogram(word),
    }))
    .sort(compareAnswers);
  const example = new Round(puzzle);
  for (const { word } of ranked) {
    example.submit(word);
    if (example.finished) return resultAnswers(example);
  }
  throw new Error("Puzzle cannot reach the target score");
}

export function totalScore(answers: readonly Answer[]) {
  return answers.reduce((score, answer) => score + answer.points, 0);
}

type Finish = readonly ResultAnswer[];

// Negative when the left finish ranks higher in the family standings.
export function compareFinishes(left: Finish, right: Finish) {
  return (
    left.length - right.length ||
    totalScore(right) - totalScore(left) ||
    countIsograms(right) - countIsograms(left)
  );
}
