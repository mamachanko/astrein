export type Puzzle = Readonly<{
  letters: string;
  center: string;
  corpus: ReadonlySet<string>;
}>;

export type Answer = Readonly<{ word: string; points: number }>;

export function isIsogram(word: string) {
  return word.length === 7 && new Set(word).size === 7;
}

export function resultAnswers(round: Round) {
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

export class Round {
  readonly puzzle: Puzzle;
  #answers: Answer[] = [];

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
  }

  get score() {
    return this.#answers.reduce((score, answer) => score + answer.points, 0);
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
