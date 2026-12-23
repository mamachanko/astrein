import { type Puzzle, Round, solutionWords } from "./round.ts";

const cellsPerRow = 7;
const editionWidth = 2;
const minimumWidth = 3 * cellsPerRow;

export type FingerprintPuzzle = Puzzle &
  Readonly<{ edition: number; codec: string }>;

function checkEdition({ edition, codec }: FingerprintPuzzle) {
  if (
    !Number.isInteger(edition) ||
    edition < 0 ||
    edition >= 255 ** editionWidth
  )
    throw new RangeError("Invalid edition");
  if (codec !== "ordered-v1") throw new Error("Unsupported fingerprint codec");
}

function writeDigits(value: bigint, width: number) {
  let text = "";
  while (width-- > 0) {
    text = String.fromCharCode(0x2801 + Number(value % 255n)) + text;
    value /= 255n;
  }
  return text;
}

// Lists of a given length occupy consecutive ranks. The empty list starts at
// zero. Extending each list by one answer gives one list per remaining choice.
function rankRange(
  solutions: number,
  target: { count: number } | { rank: bigint },
) {
  let first = 0n;
  let size = 1n;
  for (let count = 0; count <= solutions; count++) {
    const limit = first + size;
    if ("count" in target ? count === target.count : target.rank < limit)
      return { count, first, size, limit };
    first = limit;
    size *= BigInt(solutions - count);
  }
  throw new Error("Impossible fingerprint rank");
}

function replay(puzzle: Puzzle, words: readonly string[]) {
  const round = new Round(puzzle);
  for (const word of words) {
    if (typeof round.submit(word) === "string")
      throw new Error("Invalid round");
  }
  if (!round.finished) throw new Error("Unfinished round");
  return round;
}

export function encodeFingerprint(
  puzzle: FingerprintPuzzle,
  words: readonly string[],
) {
  checkEdition(puzzle);
  replay(puzzle, words);
  const available = solutionWords(puzzle);
  const { first, limit } = rankRange(available.length, { count: words.length });
  // Each position is a digit whose base shrinks as words leave the pool.
  let index = 0n;
  for (const word of words) {
    const position = available.indexOf(word);
    index = index * BigInt(available.length) + BigInt(position);
    available.splice(position, 1);
  }
  return (
    writeDigits(BigInt(puzzle.edition), editionWidth) +
    writeDigits(first + index, payloadWidth(limit))
  );
}

// Reserve enough space for every list through this length.
function payloadWidth(limit: bigint) {
  let width = minimumWidth - editionWidth;
  while (255n ** BigInt(width) < limit) width += cellsPerRow;
  return width;
}

function readDigits(text: string) {
  let value = 0n;
  for (const cell of text)
    value = value * 255n + BigInt(cell.charCodeAt(0) - 0x2801);
  return value;
}

function parseFingerprint(block: string) {
  const text = block.replace(/[ \t\r\n]/g, "");
  if (
    text.length < minimumWidth ||
    text.length % cellsPerRow ||
    /[^\u2801-\u28ff]/u.test(text)
  )
    throw new Error("Invalid fingerprint");
  return {
    text,
    edition: Number(readDigits(text.slice(0, editionWidth))),
    payload: text.slice(editionWidth),
  };
}

export function fingerprintEdition(block: string) {
  return parseFingerprint(block).edition;
}

export function formatFingerprint(block: string) {
  const { text } = parseFingerprint(block);
  const rows = [];
  for (let i = 0; i < text.length; i += cellsPerRow)
    rows.push(text.slice(i, i + cellsPerRow));
  return rows.join("\n");
}

export function decodeFingerprint(puzzle: FingerprintPuzzle, block: string) {
  const { edition, payload } = parseFingerprint(block);
  if (edition !== puzzle.edition) throw new Error("Wrong edition");
  checkEdition(puzzle);
  const available = solutionWords(puzzle);
  const rank = readDigits(payload);
  const { count, first, size, limit } = rankRange(available.length, { rank });
  if (payload.length !== payloadWidth(limit))
    throw new Error("Noncanonical fingerprint padding");

  const words: string[] = [];
  let index = rank - first;
  let suffixes = size;
  for (let i = 0; i < count; i++) {
    suffixes /= BigInt(available.length);
    const [word] = available.splice(Number(index / suffixes), 1);
    index %= suffixes;
    words.push(word);
  }
  return replay(puzzle, words);
}
