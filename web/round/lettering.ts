export const glyphs: Record<string, string> = {
  "!": "M15.5 8V22M15.5 30V31",
  A: "M5 31L14 7H17L26 31M9 23H22",
  B: "M7 31V8H16C26 8 26 19 16 19H8M16 19C28 19 28 31 16 31H7",
  C: "M25 11C19 3 5 6 5 19.5S19 36 25 28",
  D: "M7 31V8H14C29 8 29 31 14 31Z",
  E: "M24 8H7V31H25M8 19H20",
  F: "M7 31V8H24M8 19H20",
  G: "M24 11C18 4 5 6 5 19.5S19 35 25 29V21H17",
  H: "M7 8V31M24 8V31M7 19H24",
  I: "M9 8H22M15.5 9V30M9 31H22",
  J: "M10 8H23M21 9V23C21 34 8 34 6 25",
  K: "M7 8V31M24 8L8 22M15 17L25 31",
  L: "M7 8V31H24",
  M: "M5 31V8H6L15.5 22L25 8H26V31",
  N: "M7 31V8L24 31V8",
  O: "M15.5 7C1 7 1 32 15.5 32S30 7 15.5 7Z",
  P: "M7 31V8H16C28 8 28 22 16 22H8",
  Q: "M15.5 7C1 7 1 32 15.5 32S30 7 15.5 7ZM18 24L26 32",
  R: "M7 31V8H16C28 8 28 21 16 21H8M17 22.25L24.6 31",
  S: "M24 11C19 4 7 6 7 13C7 20 24 17 24 25C24 33 11 34 6 28",
  T: "M5 8H26M15.5 9V31",
  U: "M6 8V23C6 35 25 35 25 23V8",
  V: "M5 8L14 31H17L26 8",
  W: "M2 8L9 31H10L15.5 13L21 31H22L29 8",
  X: "M6 8L25 31M25 8L6 31",
  Y: "M5 8L15.5 21L26 8M15.5 21V31",
  Z: "M6 8H25L6 31H25",
};

export function drawWord(
  word: string,
  position: (index: number, length: number) => string,
  center?: string,
) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("aria-hidden", "true");
  for (const [index, letter] of [...word].entries()) {
    const path = document.createElementNS(namespace, "path");
    path.classList.add("glyph");
    path.setAttribute("d", glyphs[letter]);
    path.setAttribute("transform", position(index, word.length));
    if (letter === center) path.classList.add("accent");
    svg.append(path);
  }
  return svg;
}

// Leave room for the overhang on W at either edge.
const advance = 28;
const overhang = 5;
const height = 39;

function feedbackWord(word: string) {
  const svg = drawWord(word, (index) => `translate(${index * advance})`);
  svg.setAttribute(
    "viewBox",
    `-1 0 ${word.length * advance + overhang} ${height}`,
  );
  return svg;
}

export function showFeedback(status: HTMLElement, text: string) {
  status.className = "feedback";
  const words = text.split(" ").map((word) => ({
    word,
    uppercase: word.toUpperCase(),
  }));
  if (
    words.some(({ uppercase }) =>
      [...uppercase].some((letter) => !glyphs[letter]),
    )
  ) {
    status.textContent = text;
    return;
  }
  status.replaceChildren();
  status.style.setProperty("--advance", `${advance / height}em`);
  status.style.setProperty("--overhang", `${overhang / height}em`);
  for (const { word, uppercase } of words) {
    if (status.childElementCount) status.append(" ");
    const spelling = document.createElement("span");
    spelling.textContent = word;
    spelling.append(feedbackWord(uppercase));
    status.append(spelling);
  }
}
