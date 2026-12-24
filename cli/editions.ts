import { randomUUID } from "node:crypto";
import {
  linkSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { drawPuzzle, isPuzzleDate } from "../rules/daily.ts";
import { checkEdition, type Edition, type Release } from "../rules/edition.ts";
import { isIsogram, targetScore } from "../rules/round.ts";
import { downloadEdition } from "./release.ts";

function saveEdition(directory: string, path: string, data: Release) {
  mkdirSync(directory, { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(data), { flag: "wx" });
    // Only expose complete files. A second decoder may have finished first.
    linkSync(temporary, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  } finally {
    rmSync(temporary, { force: true });
  }
}

function readLocalEdition(path: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    if (error instanceof SyntaxError) throw new Error("Invalid edition data");
    throw new Error("Edition unavailable");
  }
}

function puzzleFor(data: Edition, date: string) {
  const puzzle = drawPuzzle({ ...data, corpus: new Set(data.corpus) }, date);
  if (puzzle.points < targetScore || !puzzle.solutions.some(isIsogram))
    throw new Error("Invalid edition data");
  return { ...puzzle, codec: data.codec };
}

export async function loadPuzzle(edition: number, date: string) {
  if (!isPuzzleDate(date)) throw new Error("Invalid puzzle date");
  const directory =
    process.env.ASTREIN_EDITIONS || join(homedir(), ".astrein", "editions");
  const path = join(directory, `${edition}.json`);
  const local = readLocalEdition(path);
  if (local !== undefined) {
    checkEdition(local, edition);
    return puzzleFor(local, date);
  }

  try {
    const data = await downloadEdition("mamachanko/astrein", edition);
    const puzzle = puzzleFor(data, date);
    saveEdition(directory, path, data);
    return puzzle;
  } catch {
    throw new Error("Edition unavailable");
  }
}
