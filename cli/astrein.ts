import { readFileSync } from "node:fs";
import { decodeFingerprint, fingerprintEdition } from "../rules/fingerprint.ts";
import { countIsograms, resultAnswers } from "../rules/round.ts";
import { loadPuzzle } from "./editions.ts";

const labels = [
  ["score", /\b(\d+)\s*P(?:unkte?)?\b/g],
  ["wordCount", /\b(\d+)\s*W(?:örter|ort)?\b/g],
  ["isogramCount", /\b(\d+)\s*I(?:sogramme?)?\b/g],
] as const;

async function decode(
  edition: number,
  { date: puzzleDate, block, message }: ReturnType<typeof readInput>,
) {
  const puzzle = await loadPuzzle(edition, puzzleDate);
  const round = decodeFingerprint(puzzle, block);
  const answers = resultAnswers(round);
  const result = {
    puzzleDate,
    edition,
    letters: puzzle.letters,
    center: puzzle.center,
    score: round.score,
    wordCount: answers.length,
    isogramCount: countIsograms(answers),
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
  const result = await decode(edition, input);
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
