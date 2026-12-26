import { chromium, expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, enter, helpButton, submit, tile } from "./play-round.ts";

test("one download lets a traveler reopen and play new Berlin puzzles offline", async ({
  baseURL,
  viewport,
}, testInfo) => {
  const launch = (offline: boolean) =>
    chromium.launchPersistentContext(testInfo.outputPath("profile"), {
      baseURL,
      viewport,
      hasTouch: true,
      reducedMotion: "reduce",
      timezoneId: "America/Los_Angeles",
      offline,
    });

  {
    await using browser = await launch(false);
    const [page] = browser.pages();
    await page.clock.setFixedTime(new Date("2026-01-03T12:00:00Z"));
    await page.goto("/?daily");
    await helpButton(page).tap();
    await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  }

  for (const { instant, date, letters, center, solutions } of dailyExamples) {
    await using browser = await launch(true);
    const [page] = browser.pages();
    await page.clock.setFixedTime(new Date(instant));
    await page.goto("/?daily");
    await helpButton(page).tap();
    await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
    await expect(page.getByRole("dialog")).toContainText(
      date.split("-").reverse().join("."),
    );
    await button(page, "Schließen").tap();
    for (const letter of letters)
      await expect(tile(page, letter, center)).toBeVisible();

    if (center !== "H") continue;
    const logo = page.getByRole("img", { name: "Astrein" });
    await expect(logo).toBeVisible();
    await logo.evaluate((image: HTMLImageElement) => image.decode());
    await submit(page, "HHHH", center);
    await expect(page.getByRole("status")).toHaveText(
      "HHHH. Nicht in der Wortliste.",
    );
    await enter(page, "H", center);
    await button(page, "Letzten Buchstaben löschen").tap();
    await button(page, "Buchstaben mischen").tap();
    await submit(page, "HAMSTER", center);
    await expect(
      page.getByLabel("Eingabe").getByText("+10", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("10 / 80", { exact: true })).toBeVisible();
    for (const word of solutions)
      if (word !== "HAMSTER") await submit(page, word, center);
    await expect(
      page.getByRole("heading", { name: "Perfekt gespielt!" }),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Du" })).toContainText(
      "80 Punkte",
    );
  }
});

test("after cache eviction, only a complete download restores offline play", async ({
  context,
  page,
}) => {
  await page.goto("/?daily");
  await helpButton(page).tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("Offline spielbar");

  await page.evaluate(async () => {
    for (const name of await caches.keys()) await caches.delete(name);
  });
  await context.route("**/index.html", (route) => route.abort());
  await page.reload();
  await helpButton(page).tap();
  await expect(help).toContainText(
    "Das Spiel konnte nicht offline gespeichert werden",
  );
  await expect(help).not.toContainText("Offline spielbar");

  await context.unroute("**/index.html");
  await page.reload();
  await helpButton(page).tap();
  await expect(help).toContainText("Offline spielbar");
  await page.close();

  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.goto("/?daily");
  const portrait = reopened.getByRole("img", { name: "Roswitha" });
  await expect(portrait).toBeVisible();
  await portrait.evaluate((image: HTMLImageElement) => image.decode());
  await button(reopened, "Roswitha anstupsen").tap();
  await expect(reopened.getByText("Na, du?")).toBeVisible();
});

test("an incomplete download leaves online play available and retries on reload", async ({
  context,
  page,
}) => {
  await context.route("**/assets/*.js", async (route) => {
    if (!route.request().serviceWorker()) return route.continue();
    await route.fulfill({
      contentType: "text/javascript",
      body: "/* truncated download */",
    });
  });
  await page.goto("/?daily");
  await helpButton(page).tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText(
    "Das Spiel konnte nicht offline gespeichert werden",
  );
  await expect(help).not.toContainText("Offline spielbar");
  await button(page, "Schließen").tap();
  await tile(page, "A").tap();
  await expect(page.getByText("A", { exact: true })).toBeVisible();

  await context.unroute("**/assets/*.js");
  await page.reload();
  await helpButton(page).tap();
  await expect(help).toContainText("Offline spielbar");
});
