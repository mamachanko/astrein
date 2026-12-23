import type { Page } from "@playwright/test";

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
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
