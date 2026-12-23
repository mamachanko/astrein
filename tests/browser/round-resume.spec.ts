import { expect, type Page, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, enter, submit, tile } from "./play-round.ts";

test.use({ timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });

const positions = (page: Page) =>
  Promise.all(
    Array.from("AENRSTW", (letter) => tile(page, letter).boundingBox()),
  );

test("resume today's finds, draft and shuffled tiles on reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-29T22:10:00Z"));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  await submit(page, "ERNST");
  await enter(page, "STER");
  const original = await positions(page);
  await button(page, "Buchstaben mischen").tap();
  const shuffled = await positions(page);
  expect(shuffled).not.toEqual(original);

  // The traveler's local date has changed, but it's still March 30 in Berlin.
  await page.clock.setFixedTime(new Date("2026-03-30T12:00:00Z"));
  await page.reload();
  await expect(page.getByText("11 / 80")).toBeVisible();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();
  expect(await positions(page)).toEqual(shuffled);
  await button(page, "2 Wörter").tap();
  await expect(page.getByRole("listitem")).toHaveText(["WASSER+6", "ERNST+5"]);
  await button(page, "Zurück zum Spiel").tap();
  await submit(page, "NE");
  await expect(page.getByText("17 / 80")).toBeVisible();
  await submit(page, "ERNST");
  await expect(page.getByRole("status")).toHaveText("Schon gefunden!");
});

test("reopen a completed daily puzzle at its result without replay", async ({
  page,
}) => {
  const { instant, solutions } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  const earlierTab = await page.context().newPage();
  await earlierTab.goto("/?daily");
  await switchApp(earlierTab, "hidden");
  await page.goto("/?daily");
  for (const word of solutions) await submit(page, word);
  await expect(page.getByText("80 / 80")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeVisible();
  await expect(page.getByText("80 / 80")).toBeVisible();
  await expect(page.getByRole("listitem").last()).toHaveText("WESTEN+6");
  await expect(button(page, "Wort prüfen")).toBeHidden();
  await expect(tile(page, "S")).toBeHidden();
  await switchApp(earlierTab, "visible");
  await expect(earlierTab.getByText("80 / 80")).toBeVisible();
  await expect(tile(earlierTab, "S")).toBeHidden();
});

for (const [start, hours, center] of [
  ["2026-03-28T23:00:00Z", 23, "S"],
  ["2026-10-24T22:00:00Z", 25, "H"],
] as const) {
  test(`offer today's puzzle without interrupting play after a ${hours}-hour Berlin day`, async ({
    page,
  }) => {
    const midnight = new Date(start);
    await page.clock.install({ time: new Date(midnight.getTime() - 60000) });
    await page.clock.pauseAt(midnight);
    await page.goto("/?daily");
    await submit(page, "WASSER", "E");
    await enter(page, "STER", "E");
    const board = page.getByRole("group", { name: "Buchstaben" });
    const before = await board.boundingBox();
    const today = button(page, "Heutiges Rätsel öffnen");
    await page.clock.fastForward(hours * 3600000 - 1000);
    await expect(today).toBeHidden();
    await page.clock.fastForward(1000);
    await expect(today).toBeInViewport({ ratio: 1 });
    expect(await board.boundingBox()).toEqual(before);
    await expect(page.getByText("STER", { exact: true })).toBeVisible();
    await submit(page, "NE", "E");
    await expect(page.getByText("12 / 80")).toBeVisible();

    await today.tap();
    await expect(tile(page, center, center)).toBeVisible();
    await expect(page.getByText("0 / 80")).toBeVisible();
    await expect(button(page, "Wort prüfen")).toBeDisabled();
    await expect(today).toBeHidden();
  });
}

// Headless tabs stay visible. Supply the browser's app-switch events explicitly.
async function switchApp(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      value,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

test("returning from another app after Berlin midnight starts today's puzzle", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  await enter(page, "ER");
  await switchApp(page, "hidden");
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(page.getByText("0 Wörter")).toBeVisible();
});

test("refocusing a window that stayed visible opens today's puzzle", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/?daily");
  await enter(page, "ER");
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
});

test("a first load completing after midnight keeps the active draft", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/?daily");
  await enter(page, "WASSE");
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow")),
  );
  await tile(page, "R").focus();
  await tile(page, "R").tap();
  await expect(page.getByText("WASSER", { exact: true })).toBeVisible();
});

test("restoring a suspended tab skips missed puzzles and opens the Berlin date", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-29T21:59:59Z"));
  await page.goto("/?daily");
  await enter(page, "WE", "E");
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await button(page, "Spielhilfe").tap();
  await expect(page.getByRole("dialog")).toContainText("31.03.2026");
});

test("finish after midnight on the original date and edition, then refresh into today", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-03-30T21:59:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/?daily");
  for (const word of dailyExamples[1].solutions.slice(0, -1))
    await submit(page, word);
  await enter(page, "WEST");
  await page.clock.fastForward(1000);
  await submit(page, "EN");
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeVisible();
  await button(page, "Spielhilfe").tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("30.03.2026");
  await expect(help).toContainText("Ausgabe 1");
  await page.reload();
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(page.getByText("0 / 80")).toBeVisible();
});

test("invalid saved puzzles leave today's puzzle playable", async ({
  page,
}) => {
  const { instant, ...puzzle } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/?daily");
  const saved = { ...puzzle, edition: 1 };
  for (const invalid of [
    { date: puzzle.date },
    { ...puzzle, edition: -1 },
    { ...puzzle, edition: 65025 },
    { ...saved, solutions: ["WASSER"] },
    { ...saved, solutions: ["WARTENS", "WASSER"], points: 16 },
    { ...saved, solutions: ["S".repeat(80)] },
    { ...saved, solutions: ["ERNST", ...saved.solutions], points: 85 },
    { ...saved, solutions: [...saved.solutions, "WERT"], points: 81 },
    { ...saved, points: 81 },
  ]) {
    await page.evaluate((puzzle) => {
      localStorage.setItem(
        "astrein.daily",
        JSON.stringify({ puzzle, answers: [], draft: "ST" }),
      );
    }, invalid);
    await page.reload();
    await expect(button(page, "Wort prüfen")).toBeDisabled();
  }
  await expect(tile(page, "S")).toBeVisible();
  await submit(page, "WASSER");
  await expect(page.getByText("6 / 80")).toBeVisible();
});
