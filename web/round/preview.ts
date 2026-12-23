import { berlinDate, drawPuzzle } from "../../rules/daily.ts";
import { isIsogram, Round } from "../../rules/round.ts";
import { playFinish } from "./finish.ts";
import { enablePaging } from "./paging.ts";
import { setupShuffle } from "./shuffle.ts";
import { testEdition } from "./test-edition.ts";

const daily = new URLSearchParams(location.search).has("daily")
  ? drawPuzzle(testEdition, berlinDate(new Date()))
  : undefined;
const fixedPuzzle = {
  letters: "WAENRTS",
  center: "S",
  corpus: new Set([
    "NEST",
    "REST",
    "WEST",
    "STRESS",
    "STERN",
    "WARTENS",
    "WASSER",
    "STERNWARTE",
    "STRASSEN",
    "RASEN",
    "TASSEN",
    "WESEN",
    "WESTEN",
    "STERNE",
    "TASTEN",
    "NESTER",
    "TESTEN",
    "ERNST",
    "TESTSTART",
    "WASSERSTRASSE",
    "WASSERSTRASSEN",
  ]),
};
const round = new Round(daily ?? fixedPuzzle);

const glyphs: Record<string, string> = {
  H: "M7 8V31M24 8V31M7 19H24",
  M: "M5 31V8H6L15.5 22L25 8H26V31",
  W: "M2 8L9 31H10L15.5 13L21 31H22L29 8",
  A: "M5 31L14 7H17L26 31M9 23H22",
  E: "M24 8H7V31H25M8 19H20",
  S: "M24 11C19 4 7 6 7 13C7 20 24 17 24 25C24 33 11 34 6 28",
  N: "M7 31V8L24 31V8",
  R: "M7 31V8H16C28 8 28 21 16 21H8M17 22.25L24.6 31",
  T: "M5 8H26M15.5 9V31",
};

function element<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const match = root.querySelector<T>(selector);
  if (!match) throw new Error(`Missing round element: ${selector}`);
  return match;
}

const board = element<HTMLFieldSetElement>("#board");
const tile = element<HTMLTemplateElement>("#tile");
const draft = element("#draft");
const check = element<HTMLButtonElement>("#check");
const remove = element<HTMLButtonElement>("#delete");
const message = element('[role="status"]');
const score = element("#score");
const count = element<HTMLButtonElement>("#count");
const progress = element<HTMLProgressElement>("progress");

let word = "";
let dismissal: number | undefined;

function showDraft(value: string, length = value.length) {
  draft.textContent = value;
  draft.style.setProperty("--length", String(Math.max(1, length)));
}

function edit(value: string) {
  cancelDelete();
  window.clearTimeout(dismissal);
  message.className = "spoken";
  word = value;
  message.textContent = word ? `Dein Wort, ${word.split("").join(" ")}` : "";
  showDraft(word);
  check.disabled = remove.disabled = !word;
}

function dismissFeedbackSoon() {
  dismissal = window.setTimeout(() => edit(""), 1200);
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
  button.onclick = () => edit(word + letter);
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
const stopShuffling = setupShuffle(shuffle, outerTiles);
window.addEventListener("pagehide", stopShuffling);

const finds = element("ol");
const results = element("#finds");
const paginate = enablePaging(
  results,
  finds,
  element("#previous"),
  element("#next"),
  element("output"),
);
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
element("#back").onclick = () => {
  review(false);
  count.focus();
};
alongside.onchange = () => review(false);

check.onclick = () => {
  const result = round.submit(word);
  if (typeof result === "string") {
    if (result === "finished") return;
    if (result === "duplicate" || result === "unknown") {
      edit("");
      message.className = "notice";
      message.textContent =
        result === "duplicate" ? "Schon gefunden!" : "Nicht in der Wortliste";
      dismissFeedbackSoon();
      return;
    }
    message.className = "correction";
    message.textContent = {
      "too-short": "Mindestens vier Buchstaben",
      "missing-center": `Das ${round.puzzle.center} fehlt`,
      "unavailable-letter": "Buchstabe nicht verfügbar",
    }[result];
    return;
  }
  edit("");
  const words = round.answers.length;
  count.textContent = `${words} ${words === 1 ? "Wort" : "Wörter"}`;
  score.textContent = `${round.score} / 80`;
  progress.value = round.score;
  showDraft(`+${result.points}`, result.word.length);
  const bonus = isIsogram(result.word) ? "Isogramm. " : "";
  const total = `${round.score} ${round.score === 1 ? "Punkt" : "Punkte"}`;
  message.textContent = `${result.word}. ${bonus}Plus ${result.points}. ${total}. ${count.textContent}.`;
  const row = document.createElement("li");
  const points = document.createElement("span");
  points.textContent = `+${result.points}`;
  row.append(result.word, points);
  finds.append(row);
  review(false);

  if (round.finished) {
    stopShuffling();
    board.disabled = shuffle.disabled = true;
    main.classList.add("finished");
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
    dismissFeedbackSoon();
  }
  paginate(words - 1);
};

const help = element("h1 button");
const dialog = element<HTMLDialogElement>("dialog");
element("#required-letter").textContent =
  `Das rote ${round.puzzle.center} muss dabei sein.`;
help.onclick = () => {
  if (daily) {
    const summary = element("#daily");
    const date = daily.date.split("-").reverse().join(".");
    summary.hidden = false;
    summary.textContent = `Tagesrätsel vom ${date} (Berliner Zeit).`;
    if (round.finished)
      summary.textContent += ` Insgesamt waren ${daily.points} Punkte möglich. Die Lösungen sind ${daily.solutions.join(", ")}.`;
  }
  dialog.showModal();
};
