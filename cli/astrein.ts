import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type DrawEdition, drawPuzzle } from "../rules/daily.ts";
import { decodeFingerprint, fingerprintEdition } from "../rules/fingerprint.ts";
import { isIsogram, targetScore } from "../rules/round.ts";
import { corpusSpelling } from "../rules/spelling.ts";

function validBoard(board: DrawEdition["pool"][number]) {
  return (
    typeof board?.letters === "string" &&
    /^[A-Z]{7}$/.test(board.letters) &&
    [...new Set(board.letters)].sort().join("") === board.letters &&
    typeof board.center === "string" &&
    board.center.length === 1 &&
    board.letters.includes(board.center)
  );
}

function loadEdition(edition: number): DrawEdition & { codec: string } {
  const directory =
    process.env.ASTREIN_EDITIONS || join(homedir(), ".astrein", "editions");
  const path = join(directory, `${edition}.json`);
  let contents: string;
  try {
    contents = readFileSync(path, "utf8");
  } catch {
    throw new Error("Edition unavailable");
  }
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(contents);
  } catch {
    throw new Error("Invalid edition data");
  }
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
    data.spelling !== "az-v1" ||
    data.scoring !== "points-v1" ||
    data.solutionOrder !== "az-v1"
  )
    throw new Error("Unsupported edition rules");
  return {
    edition,
    draw: data.draw,
    codec: data.codec,
    pool: data.pool,
    corpus: new Set(data.corpus),
  };
}

const labels = [
  ["score", /\b(\d+)\s*P(?:unkte?)?\b/g],
  ["wordCount", /\b(\d+)\s*W(?:örter|ort)?\b/g],
  ["isogramCount", /\b(\d+)\s*I(?:sogramme?)?\b/g],
] as const;

function decode(
  edition: number,
  { date: puzzleDate, block, message }: ReturnType<typeof readInput>,
) {
  const data = loadEdition(edition);
  const puzzle = drawPuzzle(data, puzzleDate);
  if (puzzle.points < targetScore || !puzzle.solutions.some(isIsogram))
    throw new Error("Invalid edition data");
  const round = decodeFingerprint({ ...puzzle, codec: data.codec }, block);
  const answers = round.answers.map((answer) => ({
    ...answer,
    isogram: isIsogram(answer.word),
  }));
  const result = {
    puzzleDate,
    edition,
    letters: puzzle.letters,
    center: puzzle.center,
    score: round.score,
    wordCount: answers.length,
    isogramCount: answers.filter((a) => a.isogram).length,
    answers,
  };
  const warnings = [];
  for (const [field, label] of labels) {
    const matches = [...message.matchAll(label)];
    if (matches.length !== 1) continue;
    const digits = matches[0][1];
    const total = Number(digits);
    const displayed = Number.isSafeInteger(total) ? total : digits;
    const calculated = result[field];
    if (displayed !== calculated)
      warnings.push({ field, displayed, calculated });
  }
  return { ...result, warnings };
}

function readShare(message: string) {
  const dates = message.match(/\b(?:\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2})\b/g);
  const blocks = message.match(
    /[\u2800-\u28ff]+(?:[ \t\r\n]+[\u2800-\u28ff]+)*/gu,
  );
  if (dates?.length !== 1 || blocks?.length !== 1)
    throw new Error("Expected one date and one fingerprint");
  const date = dates[0].split(".").reverse().join("-");
  return { date, block: blocks[0], message: message.replace(dates[0], "") };
}

function readInput([command, ...args]: string[]) {
  if (command === "decode") {
    if (!args.length) return readShare(readFileSync(0, "utf8"));
    if (args.length === 4) {
      const flags = new Map([
        [args[0], args[1]],
        [args[2], args[3]],
      ]);
      const date = flags.get("--date");
      const block = flags.get("--fingerprint");
      if (date && block) return { date, block, message: "" };
    }
  }
  throw new Error(
    "Usage: astrein decode [--date YYYY-MM-DD --fingerprint BLOCK]",
  );
}

let edition: number | undefined;
try {
  const input = readInput(process.argv.slice(2));
  edition = fingerprintEdition(input.block);
  const result = decode(edition, input);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.log(
    JSON.stringify(
      {
        error: error instanceof Error ? error.message : "Decode failed",
        edition,
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
}
