import type { Board } from "./daily.ts";
import { corpusSpelling } from "./spelling.ts";
import rulesV1 from "./v1.json" with { type: "json" };

export { rulesV1 };

export const editionLimitExclusive = 255 ** 2;

export function isEditionNumber(edition: number) {
  return (
    Number.isInteger(edition) && edition >= 0 && edition < editionLimitExclusive
  );
}

export type Edition = typeof rulesV1 & {
  edition: number;
  corpus: string[];
  pool: Board[];
};

export type Release = Edition & {
  sources: string[][];
  notices: string;
};

function validBoard(board: Board) {
  return (
    typeof board?.letters === "string" &&
    /^[A-Z]{7}$/.test(board.letters) &&
    [...new Set(board.letters)].sort().join("") === board.letters &&
    typeof board.center === "string" &&
    board.center.length === 1 &&
    board.letters.includes(board.center)
  );
}

export function checkEdition(
  data: Record<string, unknown>,
  edition: number,
): asserts data is Edition {
  if (
    data?.edition !== edition ||
    typeof data.draw !== "string" ||
    typeof data.codec !== "string" ||
    !Array.isArray(data.corpus) ||
    !data.corpus.length ||
    !data.corpus.every(
      (word: unknown) =>
        typeof word === "string" && corpusSpelling(word) === word,
    ) ||
    !Array.isArray(data.pool) ||
    !data.pool.length ||
    !data.pool.every(validBoard)
  )
    throw new Error("Invalid edition data");
  if (
    data.spelling !== rulesV1.spelling ||
    data.scoring !== rulesV1.scoring ||
    data.solutionOrder !== rulesV1.solutionOrder
  )
    throw new Error("Unsupported edition rules");
  if (data.draw !== rulesV1.draw) throw new Error("Unsupported draw rule");
  if (data.codec !== rulesV1.codec)
    throw new Error("Unsupported fingerprint codec");
}

function ordered(values: readonly string[]) {
  return values.every((value, i) => i === 0 || values[i - 1] < value);
}

export function checkRelease(
  data: Record<string, unknown>,
  edition: number,
): asserts data is Release {
  const { sources, notices } = data;
  checkEdition(data, edition);
  if (
    !ordered(data.corpus) ||
    !ordered(data.pool.map(({ letters, center }) => letters + center))
  )
    throw new Error("Unordered edition data");
  if (
    !Array.isArray(sources) ||
    sources.length !== data.corpus.length ||
    !sources.every(
      (ids: unknown) =>
        Array.isArray(ids) &&
        ids.length > 0 &&
        ids.every((id) => typeof id === "string" && id.trim()),
    )
  )
    throw new Error("Invalid edition sources");
  if (typeof notices !== "string" || !notices.trim())
    throw new Error("Missing edition notices");
}
