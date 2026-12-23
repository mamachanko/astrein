export type Puzzle = Readonly<{
  letters: string;
  center: string;
  corpus: ReadonlySet<string>;
}>;

export type Answer = Readonly<{ word: string; points: number }>;

export function isIsogram(word: string) {
  return word.length === 7 && new Set(word).size === 7;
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
    return this.score >= 80;
  }

  submit(word: string) {
    if (this.finished) return "finished";
    const { letters, center, corpus } = this.puzzle;
    if (word.length < 4) return "too-short";
    for (const letter of word) {
      if (!letters.includes(letter)) return "unavailable-letter";
    }
    if (!word.includes(center)) return "missing-center";
    if (this.#answers.some((answer) => answer.word === word))
      return "duplicate";
    if (!corpus.has(word)) return "unknown";

    const points = word.length === 4 ? 1 : isIsogram(word) ? 10 : word.length;
    const answer = Object.freeze({ word, points });
    this.#answers.push(answer);
    return answer;
  }
}
