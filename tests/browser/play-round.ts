import type { Locator, Page } from "@playwright/test";

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const helpButton = (page: Page) =>
  page.getByRole("button", { name: /Spielhilfe/ });
export const tile = (page: Page, letter: string, center = "S") =>
  button(page, letter === center ? `${center}, Pflichtbuchstabe` : letter);

export const pager = (page: Page) => ({
  previous: button(page, "Vorige Seite"),
  next: button(page, "Nächste Seite"),
  announcement: page.getByRole("status", { name: "Wörterliste" }),
});

export async function enter(page: Page, word: string, center = "S") {
  for (const letter of word) await tile(page, letter, center).tap();
}

export async function submit(page: Page, word: string, center = "S") {
  await enter(page, word, center);
  await button(page, "Wort prüfen").tap();
}

export async function openHistory(page: Page) {
  await helpButton(page).tap();
  await button(page, "Deine Ergebnisse").tap();
  return page.getByRole("dialog", { name: "Deine Ergebnisse" });
}

// Headless tabs stay visible. Supply the browser's app-switch events explicitly.
export async function switchApp(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      value,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

export const firstTwelve = [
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
];

export const cobalt = "rgb(25, 56, 152)";
export const coral = "rgb(250, 94, 64)";

export function draftInk(page: Page) {
  return page.locator("#draft svg path").evaluateAll((marks) =>
    marks.map((mark) => {
      const { left, right, top, bottom } = mark.getBoundingClientRect();
      return {
        left,
        right,
        top,
        bottom,
        y: (top + bottom) / 2,
        color: getComputedStyle(mark).stroke,
      };
    }),
  );
}

export function rowInk(row: Locator) {
  return row.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const ink = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.parentElement) continue;
      const style = getComputedStyle(text.parentElement);
      for (const [i, letter] of [...(text.textContent ?? "")].entries()) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const { bottom, right } = range.getBoundingClientRect();
        ink.push({
          letter,
          bottom,
          right,
          color: style.color,
          background: style.backgroundColor,
          font: style.fontFamily,
        });
      }
    }
    return ink;
  });
}
