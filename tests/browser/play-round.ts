import type { Page } from "@playwright/test";

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const tile = (page: Page, letter: string) =>
  button(page, letter === "S" ? "S, Pflichtbuchstabe" : letter);

export async function enter(page: Page, word: string) {
  for (const letter of word) await tile(page, letter).tap();
}

export async function submit(page: Page, word: string) {
  await enter(page, word);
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
