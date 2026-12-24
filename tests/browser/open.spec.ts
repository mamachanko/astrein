import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { berlinDate } from "../../rules/daily.ts";
import { example } from "../../tools/decoder/verify.ts";
import { expectedRevision } from "../pages.ts";
import { button, tile } from "./play-round.ts";

test("an anonymous visitor can play today’s Berlin puzzle", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const edition = page.waitForResponse(/\/editions\/\d+\.json$/);
  // Pages receives the same HTTPS link as the edition 0 history message.
  const link =
    process.env.ASTREIN_LIVE === "1" ? example.share.split("\n")[0] : "/";
  const response = await page.goto(link);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page).toHaveTitle("Astrein – Das tägliche Wortspiel");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(
    page.getByRole("heading", { name: "Astrein", level: 1 }),
  ).toBeVisible();
  const board = page.getByRole("group", { name: "Buchstaben" });
  await expect(board.getByRole("button")).toHaveCount(7, { timeout: 15000 });
  const center = board.getByRole("button", { name: /Pflichtbuchstabe/ });
  const { corpus, edition: number } = await (await edition).json();
  const letters = await board
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label")?.[0]),
    );
  const required = (await center.getAttribute("aria-label"))?.[0];
  const word = corpus.find(
    (candidate: string) =>
      candidate.length === 7 &&
      new Set(candidate).size === 7 &&
      [...candidate].every((letter) => letters.includes(letter)),
  );
  expect(word).toBeDefined();
  for (const letter of word) await tile(page, letter, required).click();
  await button(page, "Wort prüfen").click();
  await expect(page.getByText("10 / 80")).toBeVisible();
  await button(page, "Spielhilfe").click();
  const help = page.getByRole("dialog");
  await expect(help).toContainText(
    berlinDate(new Date()).split("-").reverse().join("."),
  );
  await expect(help).toContainText(`Ausgabe ${number}.`);
  await expect(help).not.toContainText("Proberunde");
  await expect(help).toContainText("Offline spielbar", { timeout: 15000 });
  expect(errors).toEqual([]);
});

test("the browser received the expected commit and edition manifest", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.locator('head meta[name="revision"]')).toHaveAttribute(
    "content",
    expectedRevision(),
  );
  if (process.env.ASTREIN_RESTORE) {
    const manifest = await request.get("/offline.json");
    expect(await manifest.text()).toBe(
      readFileSync("dist/offline.json", "utf8"),
    );
  }
});

test("HTTP visitors are redirected to HTTPS", async ({ request, baseURL }) => {
  const url = new URL("/", baseURL);
  test.skip(url.protocol !== "https:", "Pages enforces HTTPS");
  url.protocol = "http:";
  const response = await request.get(url.href, {
    maxRedirects: 0,
  });
  expect([301, 308]).toContain(response.status());
  expect(response.headers().location).toBe(`${baseURL}/`);
});

test("visitors can read the word list license and all source notices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await button(page, "Spielhilfe").click();
  await page
    .getByText("Quellen der Wortliste", { exact: true })
    .click({ timeout: 3000 });
  await expect(
    page.getByRole("link", { name: "CC BY-SA 4.0" }),
  ).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await expect(
    page.getByRole("link", { name: "OpenThesaurus" }),
  ).toHaveAttribute("href", "https://www.openthesaurus.de/about/download");
  await expect(page.getByText(/Daniel Naber/)).toBeVisible();
  await expect(page.getByText(/Markus Enzenberger/)).toBeVisible();
  await expect(page.getByText(/Loren Brichter/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("link", { name: /Alle Hinweise/ }).click();
  await expect(page.getByText(/Unicode NFC/)).toBeVisible();
});
