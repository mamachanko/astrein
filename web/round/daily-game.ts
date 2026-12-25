import {
  availablePoints,
  berlinDate,
  drawPuzzle,
  type DrawEdition,
  isEditionNumber,
  isPuzzleDate,
} from "../../rules/daily.ts";
import {
  isIsogram,
  Round,
  solutionWords,
  targetScore,
} from "../../rules/round.ts";
import { readResult, saveResult } from "./results.ts";

const key = "astrein.daily";

export function offerToday(date: string, button: HTMLButtonElement) {
  function checkDate() {
    if (berlinDate(new Date()) !== date) {
      button.hidden = false;
      return;
    }
    // Berlin midnight is on a UTC hour boundary, even on 23- and 25-hour days.
    const hour = 3600000;
    window.setTimeout(checkDate, hour - (Date.now() % hour));
  }
  checkDate();
}

type SavedGame = {
  puzzle: Omit<ReturnType<typeof drawPuzzle>, "corpus">;
  answers: string[];
  draft: string;
  order?: number[];
};

function storedGame(fallback: string | null = null) {
  try {
    return localStorage.getItem(key);
  } catch {
    // Losing storage access is not evidence that another tab changed the game.
    return fallback;
  }
}

function validGame({ puzzle, answers, draft, order }: SavedGame) {
  const { letters, center, edition, solutions, points } = puzzle;
  return (
    isPuzzleDate(puzzle.date) &&
    isEditionNumber(edition) &&
    typeof letters === "string" &&
    /^[A-Z]{7}$/.test(letters) &&
    new Set(letters).size === 7 &&
    typeof center === "string" &&
    center.length === 1 &&
    letters.includes(center) &&
    Array.isArray(solutions) &&
    solutions.every((word) => typeof word === "string") &&
    solutions.some(isIsogram) &&
    solutionWords({ letters, center, corpus: new Set(solutions) }).length ===
      solutions.length &&
    points === availablePoints(solutions) &&
    points >= targetScore &&
    Array.isArray(answers) &&
    answers.every((word) => typeof word === "string") &&
    typeof draft === "string" &&
    [...draft].every((letter) => letters.includes(letter)) &&
    (order === undefined ||
      (Array.isArray(order) &&
        order.length === 6 &&
        [0, 1, 2, 3, 4, 5].every((i) => order.includes(i))))
  );
}

function restoreRound(game: SavedGame) {
  const { puzzle } = game;
  // Only the original solutions are needed to judge today's words after an update.
  const round = new Round({ ...puzzle, corpus: new Set(puzzle.solutions) });
  for (const word of game.answers) round.submit(word);
  return round;
}

// Earlier previews kept a single round, including its original solutions.
function keepPreviousResult(game: SavedGame) {
  const { date, edition } = game.puzzle;
  if (readResult(date)) return;
  const round = restoreRound(game);
  if (round.finished && round.answers.length === game.answers.length)
    saveResult(date, edition, round);
}

function readGame(edition: DrawEdition, stored: string | null): SavedGame {
  const date = berlinDate(new Date());
  try {
    const saved: SavedGame | null = JSON.parse(stored ?? "null");
    if (saved && validGame(saved)) {
      if (saved.puzzle.date === date) {
        // Opening the page alone saved an empty board before the early launch.
        const replaceEmptyBoard =
          date === "2026-12-25" &&
          saved.puzzle.edition === 0 &&
          edition.edition === 1 &&
          !saved.answers.length &&
          !saved.draft &&
          !saved.order &&
          !readResult(date);
        if (!replaceEmptyBoard) return saved;
      } else keepPreviousResult(saved);
    }
  } catch {
    // A blocked or unreadable store must not prevent play.
  }
  const { corpus: _, ...puzzle } = drawPuzzle(edition, date);
  return { puzzle, answers: [], draft: "" };
}

export function openDaily(
  edition: DrawEdition,
  nativePromptOpen: () => boolean,
) {
  let latest = storedGame();
  const game = readGame(edition, latest);
  const { puzzle } = game;
  let result = readResult(puzzle.date);
  // The result can survive a failed write to the draft slot.
  const round = result
    ? { ...result, puzzle, finished: true as const }
    : restoreRound(game);

  function onReturn() {
    if (document.visibilityState !== "visible") return;
    if (
      puzzle.date !== berlinDate(new Date()) ||
      latest !== storedGame(latest) ||
      (!result && readResult(puzzle.date))
    )
      location.reload();
  }
  // A native prompt can settle before focus or visibility returns. Check
  // what took the player away while the request is still in progress.
  let hiddenByPrompt = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenByPrompt = nativePromptOpen();
    } else if (hiddenByPrompt) {
      hiddenByPrompt = false;
    } else onReturn();
  });
  window.addEventListener("blur", () => {
    if (nativePromptOpen()) return;
    window.addEventListener("focus", onReturn, { once: true });
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) onReturn();
  });

  function save(draft: string, order = game.order) {
    if (!(round instanceof Round)) return;
    // Never let an older tab overwrite a newer puzzle or a completed round.
    if (latest !== storedGame(latest)) return onReturn();
    const finish = round.finished
      ? saveResult(puzzle.date, puzzle.edition, round)
      : undefined;
    if (finish) result = finish.result;
    game.draft = draft;
    game.order = order;
    game.answers = round.answers.map((answer) => answer.word);
    try {
      const value = JSON.stringify(game);
      localStorage.setItem(key, value);
      latest = value;
    } catch {
      if (!finish)
        return "Spielstand nicht gespeichert. Verlassen oder Neuladen kann ihn löschen.";
    }
    if (finish && !finish.saved)
      return "Dein Ergebnis fehlt im Verlauf. Kopiere es vor dem Verlassen oder Neuladen.";
  }

  return {
    ...game,
    round,
    save,
    get result() {
      return result;
    },
  };
}
