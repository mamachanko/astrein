import { formatFingerprint } from "../../rules/fingerprint.ts";
import { type Answer, countIsograms, isIsogram } from "../../rules/round.ts";
import { offerToday } from "./daily-game.ts";
import { type DraftSource, setupDraft } from "./draft.ts";
import { playFinish } from "./finish.ts";
import { glyphs, showFeedback } from "./lettering.ts";
import { prepareOffline } from "./offline.ts";
import { enablePaging } from "./paging.ts";
import { type Result, savedResults } from "./results.ts";
import { setupRoswitha } from "./roswitha.ts";
import { setupShuffle } from "./shuffle.ts";
import { element, germanDate } from "./view.ts";

const message = element('#entry [role="status"]');
const { game, round, share } =
  import.meta.env.MODE === "round"
    ? (await import("./rehearsal.ts")).preview()
    : await (await import("../main.ts")).dailyGame(message);
const daily = game?.result ?? game?.puzzle;

function puzzleFor({ date, edition }: Pick<Result, "date" | "edition">) {
  return game?.puzzle.date === date && game.puzzle.edition === edition
    ? game.puzzle
    : undefined;
}

const playedPuzzle = daily && puzzleFor(daily);

const board = element<HTMLFieldSetElement>("#board");
const tile = element<HTMLTemplateElement>("#tile");
const draft = element("#draft");
const drawDraft = setupDraft(draft, round.puzzle.center);
const check = element<HTMLButtonElement>("#check");
const remove = element<HTMLButtonElement>("#delete");
const score = element("#score");
const count = element<HTMLButtonElement>("#count");
const progress = element<HTMLProgressElement>("progress");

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

function save(order?: number[]) {
  const notice = game?.save(word, order) ?? "";
  if (warning.textContent !== notice) showSaveStatus(notice);
}

function setDraftLength(word: string) {
  draft.style.setProperty("--length", String(Math.max(1, word.length)));
}

function edit(value: string, source: DraftSource = "input") {
  cancelDelete();
  window.clearTimeout(dismissal);
  message.className = "spoken";
  word = value;
  save();
  message.textContent = word ? `Dein Wort, ${word.split("").join(" ")}` : "";
  setDraftLength(word);
  drawDraft(word, source);
  check.disabled = remove.disabled = !word;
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
  if (!event.isPrimary || event.button !== 0 || !word) return;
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
  if (holding !== undefined && remove.hasPointerCapture(event.pointerId))
    edit(word.slice(0, -1));
};
remove.onlostpointercapture = cancelDelete;
remove.onpointercancel = cancelDelete;
window.addEventListener("blur", cancelDelete);
document.addEventListener("visibilitychange", cancelDelete);
remove.onclick = (event) => {
  if (event.detail === 0) edit(word.slice(0, -1));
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
const finish = element("main h2");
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

function findRow(answer: Answer, center: string | undefined) {
  const row = document.createElement("li");
  const points = document.createElement("span");
  points.textContent = `+${answer.points}`;
  const spelling = document.createElement("div");
  const parts = center
    ? answer.word.split(new RegExp(`(${center}+)`))
    : [answer.word];
  for (const part of parts) {
    if (center && part.startsWith(center)) {
      const accent = document.createElement("span");
      accent.className = "accent";
      accent.textContent = part;
      spelling.append(accent);
    } else spelling.append(part);
  }
  row.append(spelling, points);
  return row;
}

function wordCount(words: number) {
  return `${words} ${words === 1 ? "Wort" : "Wörter"}`;
}

function showScore() {
  const words = round.answers.length;
  count.textContent = wordCount(words);
  score.textContent = `${round.score} / 80`;
  progress.value = round.score;
  review(false);
  if (round.finished) {
    stopShuffling();
    board.disabled = shuffle.disabled = true;
    main.classList.add("finished");
    const result = game?.result;
    if (result && share) {
      const button = element("#share-finish");
      button.hidden = false;
      button.onclick = () => share(result);
    }
  }
  if (words) paginate(words - 1);
}

if (game) {
  const today = element<HTMLButtonElement>("#today");
  const prompt = element<HTMLDialogElement>("#today-dialog");
  offerToday(game.puzzle.date, today);
  today.onclick = () => {
    if (round.finished || (!word && !round.answers.length))
      return location.reload();
    today.focus();
    prompt.showModal();
  };
  element("#continue").onclick = () => prompt.close();
  element("#switch").onclick = () => location.reload();
  if (!game.result) edit(game.draft, "restore");
  finds.append(
    ...round.answers.map((answer) => findRow(answer, playedPuzzle?.center)),
  );
  showScore();
}

function clearSubmission(event: MouseEvent) {
  edit("");
  if (event.detail === 0 && !round.finished)
    element<HTMLButtonElement>("button:enabled", board).focus();
}

check.onclick = (event) => {
  if (round.finished) return;
  const result = round.submit(word);
  roswitha.react(result, round.puzzle.center);
  if (typeof result === "string") {
    if (result === "finished") return;
    if (result === "duplicate" || result === "unknown") {
      clearSubmission(event);
      showFeedback(
        message,
        result === "duplicate" ? "Schon gefunden!" : "Nicht in der Wortliste",
      );
      return;
    }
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
  clearSubmission(event);
  finds.append(findRow(result, round.puzzle.center));
  showScore();
  setDraftLength(result.word);
  draft.textContent = `+${result.points}`;
  const bonus = isIsogram(result.word) ? "Isogramm. " : "";
  const total = `${round.score} ${round.score === 1 ? "Punkt" : "Punkte"}`;
  message.textContent = `${result.word}. ${bonus}Plus ${result.points}. ${total}. ${count.textContent}.`;

  if (round.finished) {
    playFinish({
      main,
      board,
      progress,
      draft,
      actions: element("#actions"),
      heading: finish,
      results,
      alongside: alongside.matches,
    });
    finish.focus({ preventScroll: true });
  } else {
    dismissal = window.setTimeout(() => edit(""), 1200);
  }
};

const help = element<HTMLButtonElement>("#help");
const portrait = element<HTMLButtonElement>("#roswitha");
help.disabled = portrait.disabled = false;
const roswitha = setupRoswitha(
  help,
  portrait,
  element("#reply"),
  element("#reply span"),
);
const dialog = element<HTMLDialogElement>("#help-dialog");
const historyButton = element<HTMLButtonElement>("#history");
const resultDialog = element<HTMLDialogElement>("#result");
const dates = element<HTMLSelectElement>("select", resultDialog);
const history = setupFinds(element(".answers", resultDialog));

function offerHistory() {
  const results = savedResults();
  historyButton.hidden = !results.length;
  function showDay() {
    const result = results[dates.selectedIndex];
    if (share) {
      const button = element("#share-saved");
      button.hidden = false;
      button.onclick = () => share(result);
    }
    const { answers, score, edition, fingerprint } = result;
    const isograms = countIsograms(answers);
    element("#edition").textContent = `Ausgabe ${edition}`;
    element("#totals").textContent =
      `${score} Punkte · ${wordCount(answers.length)} · ${isograms} ${isograms === 1 ? "Isogramm" : "Isogramme"}`;
    element("#fingerprint").textContent = formatFingerprint(fingerprint);
    const center = puzzleFor(result)?.center;
    history.list.replaceChildren(
      ...answers.map((answer) => findRow(answer, center)),
    );
    history.paginate(0);
  }
  historyButton.onclick = () => {
    dates.replaceChildren(
      ...results.map(({ date }) => new Option(germanDate(date))),
    );
    dates.onchange = showDay;
    resultDialog.showModal();
    showDay();
  };
}
if (daily) void prepareOffline(element("#offline"));
element("#required-letter").textContent =
  daily && !playedPuzzle
    ? "Der rote Buchstabe muss dabei sein."
    : `Das rote ${round.puzzle.center} muss dabei sein.`;
help.onclick = () => {
  if (daily) {
    const summary = element("#daily");
    offerHistory();
    const date = germanDate(daily.date);
    summary.hidden = false;
    summary.textContent = `Tagesrätsel vom ${date} (Berliner Zeit), Ausgabe ${daily.edition}.`;
    if (round.finished && playedPuzzle)
      summary.textContent += ` Insgesamt waren ${playedPuzzle.points} Punkte möglich. Die Lösungen sind ${playedPuzzle.solutions.join(", ")}.`;
  }
  dialog.showModal();
};
