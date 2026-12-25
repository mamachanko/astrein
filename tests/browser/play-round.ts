import type { Page } from "@playwright/test";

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
