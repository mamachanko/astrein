import {
  availablePoints,
  berlinDate,
  drawPuzzle,
  type DrawEdition,
  isEditionNumber,
} from "../../rules/daily.ts";
import {
  isIsogram,
  Round,
  solutionWords,
  targetScore,
} from "../../rules/round.ts";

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
  button.onclick = () => location.reload();
  checkDate();
}

type SavedGame = {
  puzzle: Omit<ReturnType<typeof drawPuzzle>, "corpus">;
  answers: string[];
  draft: string;
  order?: number[];
};

function storedGame() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function validGame({ puzzle, answers, draft, order }: SavedGame) {
  const { letters, center, edition, solutions, points } = puzzle;
  return (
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

function readGame(edition: DrawEdition, stored: string | null): SavedGame {
  const date = berlinDate(new Date());
  try {
    const saved: SavedGame | null = JSON.parse(stored ?? "null");
    if (saved?.puzzle.date === date && validGame(saved)) return saved;
  } catch {
    // A blocked or unreadable store must not prevent play.
  }
  const { corpus: _, ...puzzle } = drawPuzzle(edition, date);
  return { puzzle, answers: [], draft: "" };
}

export function openDaily(edition: DrawEdition) {
  let latest = storedGame();
  const game = readGame(edition, latest);
  const { puzzle } = game;
  // Only the original solutions are needed to judge today's words after an update.
  const round = new Round({ ...puzzle, corpus: new Set(puzzle.solutions) });
  for (const word of game.answers) round.submit(word);

  function onReturn() {
    if (document.visibilityState !== "visible") return;
    if (puzzle.date !== berlinDate(new Date()) || latest !== storedGame())
      location.reload();
  }
  document.addEventListener("visibilitychange", onReturn);
  window.addEventListener("blur", () => {
    window.addEventListener("focus", onReturn, { once: true });
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) onReturn();
  });

  function save(draft: string, order = game.order) {
    // Never let an older tab overwrite a newer puzzle or a completed round.
    if (latest !== storedGame()) return onReturn();
    game.draft = draft;
    game.order = order;
    game.answers = round.answers.map((answer) => answer.word);
    try {
      const value = JSON.stringify(game);
      localStorage.setItem(key, value);
      latest = value;
    } catch {
      // Play can continue in this tab when storage is unavailable or full.
    }
  }

  return { ...game, round, save };
}
