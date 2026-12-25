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
  events: string;
  elapsed: number | null;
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

function validGame({
  puzzle,
  answers,
  draft,
  order,
  events,
  elapsed,
}: SavedGame) {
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
    typeof events === "string" &&
    /^[MR]*(?:A[AMRD]*)?$/.test(events) &&
    events.split("A").length === answers.length + 1 &&
    elapsed !== null &&
    Number.isFinite(elapsed) &&
    elapsed >= 0 &&
    typeof draft === "string" &&
    [...draft].every((letter) => letters.includes(letter)) &&
    (order === undefined ||
      (Array.isArray(order) &&
        order.length === 6 &&
        [0, 1, 2, 3, 4, 5].every((i) => order.includes(i))))
  );
}

function resume(stored: string | null, date: string) {
  try {
    const game: SavedGame | null = JSON.parse(stored ?? "null");
    if (!game || !validGame(game)) return;
    const { puzzle, answers, events, draft } = game;
    // Only the original solutions are needed to judge words after an update.
    const round = new Round({ ...puzzle, corpus: new Set(puzzle.solutions) });
    for (const word of answers)
      if (typeof round.submit(word) === "string") return;
    if (round.finished && (!events.endsWith("A") || draft)) return;
    if (puzzle.date === date) return { game, round };
    if (round.finished) {
      // Retry a failed history write before replacing yesterday's draft.
      saveResult(puzzle.date, puzzle.edition, round, game);
    }
  } catch {
    // A blocked or unreadable store must not prevent play.
  }
}

function startRound(edition: DrawEdition, date: string) {
  const { corpus, ...puzzle } = drawPuzzle(edition, date);
  const game: SavedGame = {
    puzzle,
    answers: [],
    draft: "",
    events: "",
    elapsed: null,
  };
  return { game, round: new Round({ ...puzzle, corpus }) };
}

export function openDaily(
  edition: DrawEdition,
  nativePromptOpen: () => boolean,
) {
  let latest = storedGame();
  const date = berlinDate(new Date());
  let result = readResult(date);
  const saved = resume(latest, date);
  // A result is complete even if the draft slot is missing or out of date.
  const { game, round } = result
    ? {
        game: saved?.game,
        round: { ...result, puzzle: result.record, finished: true as const },
      }
    : (saved ?? startRound(edition, date));

  // Only an accumulated duration leaves this tab. The next interaction
  // restarts the clock after a reload or an interruption.
  let playingSince: number | undefined;
  function start() {
    if (document.visibilityState === "visible")
      playingSince ??= performance.now();
  }
  function pause() {
    if (!game || playingSince === undefined || round.finished) return;
    save(game.draft);
    playingSince = undefined;
  }
  window.addEventListener("pagehide", pause);

  function stale() {
    return latest !== storedGame(latest) || (!result && readResult(date));
  }
  function onReturn() {
    if (document.visibilityState !== "visible") return;
    if (date !== berlinDate(new Date()) || stale()) location.reload();
  }
  // A native prompt can settle before focus or visibility returns. Check
  // what took the player away while the request is still in progress.
  let hiddenByPrompt = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      pause();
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

  function save(draft: string, action?: "input" | number[]) {
    if (!game || !(round instanceof Round)) return;
    // Never let an older tab overwrite a newer puzzle or a completed round.
    if (stale()) return onReturn();
    if (action) start();
    if (playingSince !== undefined) {
      const now = performance.now();
      game.elapsed = (game.elapsed ?? 0) + (now - playingSince);
      playingSince = now;
    }
    if (Array.isArray(action)) {
      game.order = action;
      game.events += "M";
    }
    const finish = round.finished
      ? saveResult(date, game.puzzle.edition, round, game)
      : undefined;
    if (finish) result = finish.result;
    game.draft = draft;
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
    date,
    puzzle: game?.puzzle,
    draft: game?.draft ?? "",
    order: game?.order,
    round,
    save,
    submit(word: string) {
      if (!game || !(round instanceof Round)) return "finished" as const;
      start();
      const submission = round.submit(word);
      if (typeof submission !== "string") game.events += "A";
      else if (submission === "duplicate") game.events += "D";
      else if (submission === "unknown") game.events += "R";
      return submission;
    },
    get result() {
      return result;
    },
  };
}
