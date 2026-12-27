import { expect, type Page, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import {
  button,
  cobalt,
  coral,
  draftInk,
  enter,
  helpButton,
  rowInk,
  submit,
  switchApp,
  tile,
} from "./play-round.ts";

test.use({ timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });

const positions = (page: Page) =>
  Promise.all(
    Array.from("AENRSTW", (letter) => tile(page, letter).boundingBox()),
  );

test("resume today's finds, draft and shuffled tiles on reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-04-09T22:10:00Z"));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  await submit(page, "ERNST");
  await enter(page, "STER");
  const ink = await draftInk(page);
  expect(ink.map((mark) => mark.color)).toEqual([
    coral,
    cobalt,
    cobalt,
    cobalt,
  ]);
  const original = await positions(page);
  await button(page, "Buchstaben mischen").tap();
  const shuffled = await positions(page);
  expect(shuffled).not.toEqual(original);

  // The traveler's local date has changed, but it's still April 10 in Berlin.
  await page.clock.setFixedTime(new Date("2026-04-10T12:00:00Z"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(page.getByText("11 / 80")).toBeVisible();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeEnabled();
  expect(await draftInk(page)).toEqual(ink);
  expect(await positions(page)).toEqual(shuffled);
  await button(page, "2 Wörter").tap();
  await expect(page.getByRole("listitem")).toHaveText(["WASSER+6", "ERNST+5"]);
  const water = await rowInk(page.getByRole("listitem").first());
  expect(water.accentedLetters).toBe("SS");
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
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Optimum" })).toContainText(
    /12\s*Wörter\s*80 Punkte\s*✦$/,
  );
  await expect(page.getByRole("list")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await button(page, "Du und Optimum vergleichen").tap();
  await expect(
    page
      .getByRole("list", { name: "Deine Wörter" })
      .getByRole("listitem")
      .last(),
  ).toHaveText(/^WESTEN\+6(?:80|81)$/);
  await expect(button(page, "Wort prüfen")).toBeHidden();
  await expect(tile(page, "S")).toBeHidden();
  await switchApp(earlierTab, "visible");
  await expect(earlierTab.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await expect(tile(earlierTab, "S")).toBeHidden();
});

for (const [start, hours, center] of [
  ["2027-03-27T23:00:00Z", 23, "S"],
  ["2029-10-27T22:00:00Z", 25, "H"],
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
    expect((await draftInk(page)).map((mark) => mark.color)).toEqual([
      cobalt,
      cobalt,
      coral,
      cobalt,
    ]);
    await submit(page, "NE", "E");
    await expect(page.getByText("12 / 80")).toBeVisible();

    await today.tap();
    const confirm = page.getByRole("dialog", { name: "Rätsel wechseln?" });
    await expect(confirm).toHaveAccessibleDescription(
      "Danach kannst du diese Runde nicht mehr fortsetzen.",
    );
    await expect(confirm).toBeFocused();
    await button(page, "Heute spielen").tap();
    await expect(tile(page, center, center)).toBeVisible();
    await expect(page.getByText("0 / 80")).toBeVisible();
    await expect(button(page, "Wort prüfen")).toBeDisabled();
    await expect(today).toBeHidden();
  });

  for (const action of ["app return", "reload"]) {
    test(`${action} opens today's puzzle after a ${hours}-hour Berlin day`, async ({
      page,
    }) => {
      const midnight = new Date(start);
      await page.clock.setFixedTime(midnight);
      await page.goto("/?daily");
      await enter(page, "STER", "E");
      if (action === "app return") await switchApp(page, "hidden");
      await page.clock.setFixedTime(
        new Date(midnight.getTime() + hours * 3600000),
      );
      if (action === "app return") await switchApp(page, "visible");
      else await page.reload();
      await expect(tile(page, center, center)).toBeVisible();
      await expect(button(page, "Wort prüfen")).toBeDisabled();
    });
  }
}

async function startBeforeMidnight(page: Page) {
  await page.clock.install({ time: new Date("2026-04-10T21:59:00Z") });
  await page.clock.pauseAt(new Date("2026-04-10T21:59:59Z"));
  await page.goto("/?daily");
  await expect(tile(page, "S")).toBeVisible();
}

for (const state of ["empty", "completed"]) {
  test(`switch directly to today's puzzle when the round is ${state}`, async ({
    page,
  }) => {
    await startBeforeMidnight(page);
    if (state === "completed") {
      for (const word of dailyExamples[1].solutions) await submit(page, word);
      await expect(
        page.getByRole("heading", { name: "Perfekt gespielt!" }),
      ).toBeVisible();
    }
    await page.clock.fastForward(1000);
    await button(page, "Heutiges Rätsel öffnen").tap();
    await expect(tile(page, "H", "H")).toBeVisible();
    await expect(page.getByText("0 / 80")).toBeVisible();
  });
}

test("keep a shuffled draft and later finds when cancelling today's puzzle", async ({
  page,
}) => {
  await startBeforeMidnight(page);
  await enter(page, "STER");
  await button(page, "Buchstaben mischen").tap();
  const shuffled = await positions(page);
  await page.clock.fastForward(1000);

  const today = button(page, "Heutiges Rätsel öffnen");
  await today.tap();
  const keepPlaying = button(page, "Weiterspielen");
  await keepPlaying.tap();
  await expect(today).toBeFocused();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();
  expect(await positions(page)).toEqual(shuffled);

  await submit(page, "NE");
  await enter(page, "WAS");
  await today.press("Enter");
  await expect(keepPlaying).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(today).toBeFocused();
  await expect(page.getByText("WAS", { exact: true })).toBeVisible();
  await expect(page.getByText("6 / 80")).toBeVisible();
  expect(await positions(page)).toEqual(shuffled);
  await button(page, "1 Wort").tap();
  await expect(page.getByRole("listitem")).toHaveText("STERNE+6");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText(
    "10.04.2026 (Berliner Zeit).",
  );
});

test("keep both choices reachable on a short screen with doubled text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 400 });
  await startBeforeMidnight(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await enter(page, "STER");
  await page.clock.fastForward(1000);
  await button(page, "Heutiges Rätsel öffnen").tap();
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("dialog").getByRole("heading")).toBeInViewport({
    ratio: 1,
  });
  await expect(
    page.getByText("Danach kannst du diese Runde nicht mehr fortsetzen."),
  ).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Weiterspielen")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(button(page, "Heute spielen")).toBeInViewport({ ratio: 1 });
});

test("returning from another app after Berlin midnight starts today's puzzle", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-04-10T21:59:59Z"));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  await enter(page, "ER");
  await switchApp(page, "hidden");
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(page.locator("#draft")).toBeEmpty();
  await expect(page.getByText("0 Wörter")).toBeVisible();
});

test("refocusing a window that stayed visible opens today's puzzle", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-04-10T21:59:59Z"));
  await page.goto("/?daily");
  await enter(page, "ER");
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(page.locator("#draft")).toBeEmpty();
});

test("a first load completing after midnight keeps the active draft", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-04-10T21:59:59Z"));
  await page.goto("/?daily");
  await enter(page, "WASSE");
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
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
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(page.locator("#draft")).toBeEmpty();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("11.04.2026");
});

test("finish after midnight on the original date, then refresh into today", async ({
  page,
}) => {
  await startBeforeMidnight(page);
  for (const word of dailyExamples[1].solutions.slice(0, -1))
    await submit(page, word);
  await enter(page, "WEST");
  await page.clock.fastForward(1000);
  await submit(page, "EN");
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeVisible();
  await helpButton(page).tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("10.04.2026");
  await expect(help).not.toContainText("Ausgabe");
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

  for (const invalid of [
    { date: puzzle.date },
    { ...puzzle, letters: "WAENRST" },
    { ...puzzle, center: "W" },
    { ...puzzle, solutions: ["WASSER"] },
    { ...puzzle, solutions: ["WARTENS", "WASSER"], points: 16 },
    { ...puzzle, solutions: ["S".repeat(80)] },
    { ...puzzle, solutions: ["ERNST", ...puzzle.solutions], points: 85 },
    { ...puzzle, solutions: [...puzzle.solutions, "WERT"], points: 81 },
    { ...puzzle, points: 81 },
  ]) {
    await page.evaluate((puzzle) => {
      localStorage.setItem(
        "astrein.daily",
        JSON.stringify({
          puzzle,
          answers: [],
          draft: "STER",
          events: "",
          elapsed: 5000,
        }),
      );
    }, invalid);
    await page.reload();
    await expect(button(page, "Wort prüfen")).toBeDisabled();
  }
  await expect(tile(page, "S")).toBeVisible();
  await submit(page, "WASSER");
  await expect(page.getByText("6 / 80")).toBeVisible();
});
