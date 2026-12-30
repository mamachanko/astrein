import { berlinDate } from "../../rules/daily.ts";
import {
  isIsogram,
  isogramsOf,
  optimalSolution,
  Round,
  resultAnswers,
} from "../../rules/round.ts";
import { setupCheck } from "./check.ts";
import { offerToday } from "./daily-game.ts";
import { canAnimateDraft, type DraftSource, setupDraft } from "./draft.ts";
import { playFinish } from "./finish.ts";
import { showFinish, showSavedFinish } from "./finish-result.ts";
import { glyphs, showFeedback } from "./lettering.ts";
import { prepareOffline } from "./offline.ts";
import { enablePaging } from "./paging.ts";
import { showReaction } from "./paw.ts";
import { savedResults } from "./results.ts";
import { setupRoswitha } from "./roswitha.ts";
import { setupScore } from "./score.ts";
import { setupSharing } from "./sharing.ts";
import { setupShuffle } from "./shuffle.ts";
import { reload } from "./version.ts";
import { element, findRow, germanDate, openDialog, wordCount } from "./view.ts";

const message = element('#entry [role="status"]');
const { game, round } =
  import.meta.env.MODE === "round"
    ? (await import("./rehearsal.ts")).preview()
    : await (await import("../main.ts")).dailyGame(message);
const daily = game?.result ?? game?.puzzle;

const board = element<HTMLFieldSetElement>("#board");
const tile = element<HTMLTemplateElement>("#tile");
const draft = element("#draft");
const drawDraft = setupDraft(draft, round.puzzle.center);
const check = element<HTMLButtonElement>("#check");
const drawCheck = setupCheck(check);
const remove = element<HTMLButtonElement>("#delete");
// PROTOTYPE: rehearsal only, never in the public build.
const triple =
  import.meta.env.MODE === "round"
    ? (await import("./triple-clear.ts")).setupTripleClear(
        remove,
        draft,
        () => word,
        (value) => edit(value),
      )
    : undefined;
function backspace() {
  if (triple) triple.tap();
  else edit(word.slice(0, -1));
}
const count = element<HTMLButtonElement>("#count");
const progress = element<HTMLProgressElement>("progress");
const score = setupScore(element("#score"), progress);

let word = "";
let dismissal: number | undefined;

const warning = element("#save-warning");
function showSaveStatus(notice = "") {
  warning.textContent = notice;
  element("#resume").textContent =
    (notice || "Dein Spielstand bleibt in diesem Browser.") +
    " Ab Mitternacht kannst du weiterspielen oder mit „Heute“ zum neuen Rätsel wechseln. Wenn du zurückkommst oder neu lädst, öffnet sich das aktuelle Rätsel.";
}

if (daily) showSaveStatus();

function save(action?: "input" | number[]) {
  const notice = game?.save(word, action) ?? "";
  if (warning.textContent !== notice) showSaveStatus(notice);
}

function setDraftLength(word: string) {
  draft.style.setProperty("--length", String(Math.max(1, word.length)));
}

function edit(value: string, source: DraftSource = "input") {
  cancelDelete();
  window.clearTimeout(dismissal);
  score.settle();
  message.className = "spoken";
  word = value;
  save(source === "input" ? "input" : undefined);
  message.textContent = word ? `Dein Wort, ${word.split("").join(" ")}` : "";
  setDraftLength(word);
  drawDraft(word, source);
  remove.disabled = !word;
  drawCheck(word.length, source);
  triple?.edited();
}

function makeTile(letter: string) {
  const button = element<HTMLButtonElement>(
    "button",
    tile.content.cloneNode(true) as DocumentFragment,
  );
  const center = letter === round.puzzle.center;
  button.className = center ? "center" : "outer";
  button.setAttribute(
    "aria-label",
    center ? `${letter}, Pflichtbuchstabe` : letter,
  );
  element<SVGPathElement>(".letter", button).setAttribute("d", glyphs[letter]);
  button.onclick = () => {
    roswitha.dismiss();
    edit(word + letter);
  };
  return button;
}

const centerTile = makeTile(round.puzzle.center);
const outerTiles = [...round.puzzle.letters]
  .filter((letter) => letter !== round.puzzle.center)
  .map(makeTile);

board.append(...outerTiles.toSpliced(outerTiles.length / 2, 0, centerTile));

let holding: number | undefined;
function cancelDelete() {
  window.clearTimeout(holding);
  holding = undefined;
}

remove.onpointerdown = (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  if (!word && !triple?.undoable()) return;
  remove.setPointerCapture(event.pointerId);
  holding = window.setTimeout(() => edit(""), 500);
};
remove.onpointermove = (event) => {
  if (!remove.hasPointerCapture(event.pointerId)) return;
  const { left, right, top, bottom } = remove.getBoundingClientRect();
  if (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  )
    cancelDelete();
};
remove.onpointerup = (event) => {
  if (holding !== undefined && remove.hasPointerCapture(event.pointerId)) {
    cancelDelete();
    backspace();
  }
};
remove.onlostpointercapture = cancelDelete;
remove.onpointercancel = cancelDelete;
window.addEventListener("blur", cancelDelete);
document.addEventListener("visibilitychange", cancelDelete);
remove.onclick = (event) => {
  if (event.detail === 0) backspace();
};

const shuffle = element<HTMLButtonElement>("#shuffle");
shuffle.disabled = false;
const stopShuffling = setupShuffle(shuffle, outerTiles, game?.order, save);
window.addEventListener("pagehide", stopShuffling);

function setupFinds(container: HTMLElement) {
  const template = element<HTMLTemplateElement>("#found-words");
  container.append(template.content.cloneNode(true));
  const list = element("ol", container);
  const paginate = enablePaging(
    container,
    list,
    element(".previous", container),
    element(".next", container),
    element("output", container),
  );
  return { list, paginate };
}

const results = element("#finds");
const { list: finds, paginate } = setupFinds(results);
const finish = element("#finish");
const heading = element("h2", finish);
const shareFinish = setupSharing(
  element<HTMLButtonElement>("#share-finish"),
  element("#share-help"),
);
const main = element("main");
const alongside = matchMedia("(orientation: landscape) and (height >= 510px)");

function review(open: boolean) {
  main.classList.toggle("reviewing", open);
  count.disabled = alongside.matches || round.finished || !round.answers.length;
  if (count.disabled) count.removeAttribute("aria-expanded");
  else count.setAttribute("aria-expanded", String(open));
  if (open) paginate(0);
}

count.onclick = () => review(!main.classList.contains("reviewing"));
element(".back", results).onclick = () => {
  review(false);
  count.focus();
};
alongside.onchange = () => review(false);

function showRound() {
  const words = round.answers.length;
  count.textContent = wordCount(words);
  review(false);
  if (round.finished) {
    stopShuffling();
    board.disabled = shuffle.disabled = true;
    main.classList.add("finished");
    const result = game?.result;
    if (result) showFinish(result);
    else if (round instanceof Round)
      showFinish({
        answers: resultAnswers(round),
        optimal: optimalSolution(round.puzzle),
        isograms: isogramsOf(round.puzzle),
        record: { center: round.puzzle.center, details: null },
      });
  }
  if (words) paginate(words - 1);
}

if (game) {
  const today = element<HTMLButtonElement>("#today");
  const prompt = element<HTMLDialogElement>("#today-dialog");
  offerToday(game.date, today);
  today.onclick = (event) => {
    if (round.finished || (!word && !round.answers.length))
      return location.reload();
    today.focus();
    openDialog(prompt, event);
  };
  element("#continue").onclick = () => prompt.close();
  element("#switch").onclick = () => location.reload();
  if (!game.result) edit(game.draft, "restore");
  finds.append(
    ...round.answers.map((answer) => findRow(answer, round.puzzle.center)),
  );
  score.show(round.score);
  showRound();
  if (game.result) shareFinish(game.result);
}

function clearSubmission(event: MouseEvent) {
  edit("");
  if (event.detail === 0 && !round.finished)
    element<HTMLButtonElement>("button:enabled", board).focus();
}

check.onclick = (event) => {
  if (round.finished) return;
  const result = game ? game.submit(word) : round.submit(word);
  roswitha.react(result, round.puzzle.center);
  if (result === "finished") return;
  if (result === "duplicate") {
    clearSubmission(event);
    showFeedback(message, "Schon gefunden!");
    return;
  }
  if (typeof result === "string" && result !== "unknown") {
    showFeedback(
      message,
      {
        "too-short": "Mindestens vier Buchstaben",
        "missing-center": `Das ${round.puzzle.center} fehlt`,
        "unavailable-letter": "Buchstabe nicht verfügbar",
      }[result],
    );
    return;
  }

  const spelling = word;
  const ink = element<SVGSVGElement>("svg", draft);
  clearSubmission(event);
  const reason = "Nicht in der Wortliste";
  const delay = showReaction(
    draft,
    ink,
    result === "unknown"
      ? { kind: "unknown", reason }
      : {
          kind: "answer",
          points: result.points,
          destination: score.tip(round.score),
        },
  );
  if (!round.finished)
    dismissal = window.setTimeout(() => edit("", "restore"), delay);
  if (result === "unknown") {
    message.textContent = `${spelling}. ${reason}.`;
    return;
  }

  finds.append(findRow(result, round.puzzle.center));
  if (canAnimateDraft(draft)) score.charge(round.score);
  else score.show(round.score);
  showRound();
  const bonus = isIsogram(result.word) ? "Isogramm. " : "";
  const total = `${round.score} ${round.score === 1 ? "Punkt" : "Punkte"}`;
  message.textContent = `${result.word}. ${bonus}Plus ${result.points}. ${total}. ${count.textContent}.`;

  if (round.finished) {
    // Drawing the picture blocks the page and would make the highlight stutter.
    const highlight = ink.getAnimations?.({ subtree: true }) ?? [];
    void Promise.allSettled(highlight.map(({ finished }) => finished)).then(
      () => {
        if (game?.result) shareFinish(game.result);
      },
    );
    playFinish({
      main,
      title: element("#title"),
      board,
      progress,
      draft,
      actions: element("#actions"),
      finish,
      results: element("#comparison-body"),
    });
    heading.focus({ preventScroll: true });
  }
};

const help = element<HTMLButtonElement>("#help");
const portrait = element<HTMLButtonElement>("#roswitha");
help.disabled = portrait.disabled = false;
const reply = element<HTMLButtonElement>("#reply");
const roswitha = setupRoswitha(help, portrait, reply, element("#reply span"));
const dialog = element<HTMLDialogElement>("#help-dialog");
// The dialog returns focus to the title, which an offer may be covering.
dialog.onclose = () => {
  if (help.inert) reply.focus();
};
const historyButton = element<HTMLButtonElement>("#history");
const resultDialog = element<HTMLDialogElement>("#result");
const dates = element<HTMLSelectElement>("select", resultDialog);
const shareSaved = setupSharing(
  element<HTMLButtonElement>("#share-saved"),
  element("#saved-share-help"),
);

function offerHistory() {
  const results = savedResults();
  historyButton.hidden = !results.length;
  function showDay() {
    const result = results[dates.selectedIndex];
    shareSaved(result);
    showSavedFinish(result);
  }
  historyButton.onclick = (event) => {
    dates.replaceChildren(
      ...results.map(({ date }) => new Option(germanDate(date))),
    );
    dates.onchange = showDay;
    openDialog(resultDialog, event);
    showDay();
  };
}

function offerVersion() {
  // A reload would lose an unsaved round or open the next day's puzzle. The
  // new page may take a moment to read the date.
  const safe = () =>
    !warning.textContent &&
    berlinDate(new Date(Date.now() + 60000)) === daily?.date;
  if (!safe()) return;
  roswitha.offer("Neue Version da!", "Neu laden", () => {
    if (safe()) reload();
  });
}

if (daily) void prepareOffline(element("#offline"), offerVersion);
element("#required-letter").textContent =
  `Das rote ${round.puzzle.center} muss dabei sein.`;
help.onclick = (event) => {
  if (daily) {
    const summary = element("#daily");
    offerHistory();
    const date = germanDate(daily.date);
    summary.hidden = false;
    summary.textContent = `Tagesrätsel vom ${date} (Berliner Zeit).`;
    const playedPuzzle = game?.puzzle;
    if (
      round.finished &&
      playedPuzzle &&
      playedPuzzle.date === daily.date &&
      playedPuzzle.letters === round.puzzle.letters &&
      playedPuzzle.center === round.puzzle.center
    )
      summary.textContent += ` Insgesamt waren ${playedPuzzle.points} Punkte möglich. Die Lösungen sind ${playedPuzzle.solutions.join(", ")}.`;
  }
  openDialog(dialog, event);
};
