import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { berlinDate } from "../../rules/daily.ts";
import { expectedRevision, expectedVersion } from "../pages.ts";
import { comparisonSpielzettel } from "../spielzettel.ts";
import { button, helpButton, link, tile } from "./play-round.ts";

test("an anonymous visitor can play today’s Berlin puzzle", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const game = page.waitForResponse("**/game.json");
  const response = await page.goto("/");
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
  const { corpus } = await (await game).json();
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
  await helpButton(page).click();
  const help = page.getByRole("dialog");
  await expect(help).toContainText(
    berlinDate(new Date()).split("-").reverse().join("."),
  );
  await expect(help).not.toContainText("Ausgabe");
  await expect(help).not.toContainText("Proberunde");
  await expect(help).toContainText("Offline spielbar", { timeout: 15000 });
  expect(errors).toEqual([]);
});

test("the browser received the expected commit and offline manifest", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.locator('head meta[name="revision"]')).toHaveAttribute(
    "content",
    expectedRevision(),
  );
  const manifest = await request.get("/offline.json");
  expect(await manifest.text()).toBe(readFileSync("dist/offline.json", "utf8"));
});

test.describe("version", () => {
  test.skip(
    !!process.env.ASTREIN_RESTORE,
    "Earlier builds have no version line",
  );

  test("the help names the running version", async ({ page }) => {
    await page.goto("/");
    await helpButton(page).click();
    await expect(
      page.getByRole("dialog").getByText(expectedVersion(), { exact: true }),
    ).toBeVisible();
  });

  test("the load error names the version", async ({ page }) => {
    await page.route("**/game.json", (route) => route.abort());
    await page.goto("/");
    const error = page.getByRole("dialog", {
      name: "Das Rätsel konnte nicht geladen werden.",
    });
    await expect(
      error.getByText(expectedVersion(), { exact: true }),
    ).toBeVisible();
  });

  for (const [state, url, text] of [
    ["readable", link(comparisonSpielzettel, 2), "Die Runde im Vergleich"],
    ["unreadable", link(comparisonSpielzettel), "nicht unterstützt"],
  ])
    test(`the page for a Spielzettel names the version (${state})`, async ({
      page,
    }) => {
      await page.goto(url);
      const main = page.getByRole("main");
      await expect(main).toContainText(text);
      await expect(
        main.getByText(expectedVersion(), { exact: true }),
      ).toBeVisible();
    });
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
  await helpButton(page).click();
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
