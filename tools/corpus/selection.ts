import { hash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { type Board, buildPool } from "../../rules/daily.ts";
import type { GameData } from "../../rules/game-data.ts";
import { minimumWordLength, targetScore } from "../../rules/round.ts";
import { corpusSpelling } from "../../rules/spelling.ts";
import { decodeSelection, type Selection } from "./masks.ts";
import {
  communityNotice,
  publicCredits,
  selectionCredits,
  selectionNotices,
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
      ["linguistic.ts", "policy.ts"].map((file) =>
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

function withCommunityWords(game: GameData): GameData {
  const file = "corpus/community.txt";
  return verify(file, () => {
    if (!lstatSync(file).isFile()) throw new Error();
    const text = readFileSync(file, "utf8");
    if (!text) return game;
    if (!text.endsWith("\n")) throw new Error();
    const words = new Set(game.corpus);
    for (const word of text.slice(0, -1).split("\n")) {
      if (corpusSpelling(word) !== word || words.has(word)) throw new Error();
      words.add(word);
    }
    return {
      ...game,
      corpus: [...words].sort(),
      notices: game.notices + communityNotice,
    };
  });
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
    return withCommunityWords(game);
  } catch (error) {
    // File and parser errors can carry private paths, spellings or boards.
    throw new CorpusInputError(
      error instanceof CorpusInputError
        ? error.message
        : "Cannot verify corpus selection.",
    );
  }
}
