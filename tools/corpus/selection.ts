import { hash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { type Board, buildPool, eligiblePairs } from "../../rules/daily.ts";
import type { GameData } from "../../rules/game-data.ts";
import { minimumWordLength, targetScore } from "../../rules/round.ts";
import { corpusSpelling } from "../../rules/spelling.ts";
import { decodeSelection, type Selection } from "./masks.ts";
import {
  communityNotice,
  publicCredits,
  selectionCredits,
  selectionNotices,
  unwantedNotice,
} from "./notices.ts";
import {
  CorpusInputError,
  type ResolvedCorpus,
  resolveCorpus,
  verify,
} from "./resolve.ts";

function digest(value: unknown) {
  return hash("sha256", JSON.stringify(value));
}

export function selectionReview(
  corpus: ResolvedCorpus,
  {
    spellings,
    supportedIsogramSets,
    pairs,
  }: Selection & { pairs: readonly Board[] },
) {
  return {
    ...corpus.inputs,
    selectionNoticesSha256: hash("sha256", selectionNotices),
    linguisticSha256: digest(
      JSON.parse(readFileSync("corpus/linguistic.json", "utf8")),
    ),
    policySha256: digest(
      [
        "linguistic.ts",
        "policy.ts",
        "family-sources.ts",
        "adjectives.ts",
        "nouns.ts",
        "grammar.ts",
      ].map((file) =>
        readFileSync(new URL(file, import.meta.url), "utf8").replaceAll(
          "\r\n",
          "\n",
        ),
      ),
    ),
    settings: {
      targetScore,
      minimumWordLength,
      ...corpus.eligibility.settings,
    },
    spellingsSha256: digest([...spellings].sort()),
    supportedSetsSha256: digest([...supportedIsogramSets].sort()),
    eligiblePairsSha256: digest(pairs),
  };
}

export function gameData({
  spellings,
  supportedIsogramSets,
  eligibility,
  credits,
  notices,
}: Selection &
  Pick<ResolvedCorpus, "eligibility" | "credits" | "notices">): GameData {
  if (!supportedIsogramSets) throw new Error("Missing isogram support");
  return {
    corpus: [...spellings].sort(),
    pool: buildPool(spellings, eligibility, supportedIsogramSets),
    notices,
    sources: publicCredits(credits),
  };
}

function wordList(file: string) {
  return verify(file, () => {
    if (!lstatSync(file).isFile()) throw new Error();
    const text = readFileSync(file, "utf8");
    const words = new Set<string>();
    if (!text) return words;
    if (!text.endsWith("\n")) throw new Error();
    for (const word of text.slice(0, -1).split("\n")) {
      if (corpusSpelling(word) !== word || words.has(word)) throw new Error();
      words.add(word);
    }
    return words;
  });
}

function curate(game: GameData): GameData {
  const selected = new Set(game.corpus);
  const community = wordList("corpus/community.txt");
  const unwanted = wordList("corpus/unwanted.txt");
  if ([...community].some((word) => selected.has(word)))
    throw new CorpusInputError(
      "Cannot verify corpus/community.txt. It lists a word from the reviewed selection. To restore an unwanted word, delete its line from corpus/unwanted.txt.",
    );
  if ([...unwanted].some((word) => !selected.has(word)))
    throw new CorpusInputError(
      "Cannot verify corpus/unwanted.txt. It lists a word outside the reviewed selection. Check the spelling. To withdraw a community word, delete its line from corpus/community.txt.",
    );
  const corpus = game.corpus
    .filter((word) => !unwanted.has(word))
    .concat(...community)
    .sort();
  // The draw depends on the pool's size and order, so no board can drop out.
  const playable = new Set(
    eligiblePairs(new Set(corpus)).map(
      ({ letters, center }) => letters + center,
    ),
  );
  if (game.pool.some(({ letters, center }) => !playable.has(letters + center)))
    throw new CorpusInputError(
      "Cannot verify corpus/unwanted.txt. It leaves a board without an isogram or 80 points. Keep the word or review a new selection.",
    );
  return {
    ...game,
    corpus,
    notices:
      game.notices +
      (community.size ? communityNotice : "") +
      (unwanted.size ? unwantedNotice : ""),
  };
}

export function resolveRelease() {
  try {
    const corpus = resolveCorpus();
    const review = JSON.parse(readFileSync("corpus/selection.json", "utf8"));
    const selection = decodeSelection(
      corpus.spellings,
      readFileSync("corpus/selection.bin"),
    );
    const game = gameData({
      eligibility: corpus.eligibility,
      ...selection,
      credits: { ...corpus.credits, ...selectionCredits },
      notices: corpus.notices + selectionNotices,
    });
    const actual = selectionReview(corpus, {
      ...selection,
      pairs: game.pool,
    });
    if (!isDeepStrictEqual(review, actual)) throw new Error();
    return curate(game);
  } catch (error) {
    // File and parser errors can carry private paths, spellings or boards.
    throw new CorpusInputError(
      error instanceof CorpusInputError
        ? error.message
        : "Cannot verify corpus selection.",
    );
  }
}
