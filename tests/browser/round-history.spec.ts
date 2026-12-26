import { expect, type Locator, type Page, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { comparisonSpielzettel, sampleSpielzettel } from "../spielzettel.ts";
import {
  button,
  cobalt,
  comparisonLines,
  coral,
  draftInk,
  enter,
  helpButton,
  openHistory,
  rowInk,
  submit,
} from "./play-round.ts";

test.use({ reducedMotion: "reduce", timezoneId: "America/Los_Angeles" });

test("review the complete result offline without disturbing today's draft", async ({
  page,
  context,
}) => {
  const answers = [
    "WASSER+6",
    "STERNWARTE+10",
    "STRASSEN+8",
    "TASSEN+6",
    "WESEN+5",
    "WESTEN+6",
    "STERNE+6",
    "TASTEN+6",
    "NESTER+6",
    "TESTEN+6",
    "ERNST+5",
    "WARTENS+10",
  ];
  await page.clock.setFixedTime(new Date("2026-04-10T21:59:59Z"));
  await page.goto("/?daily");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await button(page, "Schließen").tap();
  await context.setOffline(true);

  for (const answer of answers.slice(0, -1))
    await submit(page, answer.split("+")[0]);
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await submit(page, "WARTENS");
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );

  await page.reload();
  await enter(page, "HAM", "H");
  const requests: string[] = [];
  context.on("request", (request) => {
    if (request.url().startsWith("http")) requests.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 480 });
  const result = await openHistory(page);
  await expect(result.getByRole("option")).toHaveText(["10.04.2026"]);
  await expect(
    result.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeVisible();
  for (const name of ["Du", "Optimum"])
    await expect(result.getByRole("region", { name })).toContainText(
      /12\s*Wörter\s*80 Punkte\s*1 Isogramm$/,
    );
  await expect(result.getByRole("list")).toHaveCount(0);
  const own = result.getByRole("button", { name: /Deine Wörter/ });
  const best = result.getByRole("button", { name: /Optimale Lösung/ });
  await expect(own).toHaveAttribute("aria-expanded", "false");
  await best.press("Enter");
  await expect(best).toHaveAccessibleName("Optimale Lösung ausblenden");
  const solution = result.getByRole("list", { name: "Optimale Lösung" });
  await expect(solution.getByRole("listitem").first()).toHaveText("WARTENS+10");
  await expect(solution.getByLabel("Isogramm")).toHaveCount(1);
  await own.tap();
  const rows = result
    .getByRole("list", { name: "Deine Wörter" })
    .getByRole("listitem");
  expect((await rowInk(rows.first())).accentedLetters).toBe("SS");
  await expect(rows).toHaveText(answers);
  await expect(solution).toBeVisible();
  await best.press("Space");
  await expect(solution).toBeHidden();
  await expect(own).toHaveAttribute("aria-expanded", "true");
  await result.getByText("Spielverlauf · 1 Min.").tap();
  await expect(result).toContainText("11. Wort → 12. Wort");
  const sent = await page.evaluateHandle(() => {
    const calls: ShareData[] = [];
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        calls.push(data);
        if (calls.length === 2)
          throw new DOMException("Cancelled", "AbortError");
      },
    });
    return calls;
  });
  const open = result.getByRole("button", { name: "Ergebnis teilen" });
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const send = dialog.getByRole("button", { name: "Teilen" });
  await send.tap();
  await send.tap();
  await expect(dialog.getByRole("status")).toHaveText("");
  await send.tap();
  expect(
    await sent.evaluate((calls) => calls.map(({ files }) => files?.[0].name)),
  ).toEqual([
    "Astrein-2026-04-10.png",
    "Astrein-2026-04-10.png",
    "Astrein-2026-04-10.png",
  ]);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(own).toHaveAccessibleName("Deine Wörter ausblenden");
  await expect(rows.last()).toHaveText("WARTENS+10");
  expect(requests).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(button(page, "Deine Ergebnisse")).toBeFocused();
  await button(page, "Schließen").tap();
  await expect(page.getByText("HAM", { exact: true })).toBeVisible();
  expect((await draftInk(page)).map((mark) => mark.color)).toEqual([
    coral,
    cobalt,
    cobalt,
  ]);
  await submit(page, "STER", "H");
  await expect(page.getByText("10 / 80")).toBeVisible();

  // The same seven letters are also used on a day centered on E.
  await page.clock.setFixedTime(new Date(dailyExamples[0].instant));
  await page.reload();
  await enter(page, "WE", "E");
  const history = await openHistory(page);
  await history.getByRole("button", { name: "Deine Wörter anzeigen" }).tap();
  const water = await rowInk(history.getByRole("listitem").first());
  expect(water.accentedLetters).toBe("SS");
});

test("history aligns 12 and 7 on one line at 320px with 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.addInitScript((record) => {
    localStorage.setItem(
      `astrein.result.${record.date}`,
      JSON.stringify(record),
    );
  }, comparisonSpielzettel);
  await page.goto("/?daily");
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const history = await openHistory(page);
  await page.evaluate(() => document.fonts.ready);

  const own = history.getByRole("region", { name: "Du", exact: true });
  const best = history.getByRole("region", { name: "Optimum" });
  const played = await comparisonLines(own, "12");
  expect(played.count).toHaveLength(1);
  expect(played.stats).toHaveLength(2);
  expect(await comparisonLines(best, "7")).toEqual(played);
});

test("a saved finish takes precedence over a stale draft when storage fills up", async ({
  page,
}) => {
  const { instant, solutions } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/?daily");
  for (const word of solutions.slice(0, -1)) await submit(page, word);
  await enter(page, "WESTEN");
  const stale = await page.context().newPage();
  await stale.goto("/?daily");
  await expect(stale.getByText("WESTEN", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "astrein.daily")
        throw new DOMException("Storage full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await button(page, "Wort prüfen").tap();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await button(stale, "Letzten Buchstaben löschen").tap();
  await expect(stale.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await page.reload();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await button(page, "Deine Wörter anzeigen").tap();
  await expect(page.getByRole("listitem").last()).toHaveText("WESTEN+6");
  await expect(button(page, "Wort prüfen")).toBeHidden();
  const history = await openHistory(page);
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await expect(
    page.getByRole("img", { name: /80 Punkte, 12 Wörter, 1 Isogramm/ }),
  ).toBeVisible();
});

async function openAfterUpdate(page: Page, date = dailyExamples[0].date) {
  // A finish whose history write failed. The original corpus also accepted WAREN.
  const { instant, ...puzzle } = dailyExamples[0];
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.goto("/");
  await page.evaluate(
    (puzzle) => {
      localStorage.setItem(
        "astrein.daily",
        JSON.stringify({
          puzzle: {
            ...puzzle,
            solutions: [...puzzle.solutions, "WAREN"].sort(),
            points: 86,
          },
          events: "AAAAAAAAAAAAA",
          elapsed: 420000,
          answers: puzzle.solutions,
          draft: "",
        }),
      );
    },
    { ...puzzle, date },
  );

  await page.goto("/?daily");
}

test("ignore a completion with an expanded year instead of a puzzle date", async ({
  page,
}) => {
  await openAfterUpdate(page, "+012345-05");
  await helpButton(page).tap();
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
});

test("returning to a finished date keeps the original board and the newer draft", async ({
  page,
}) => {
  await openAfterUpdate(page);
  await enter(page, "STER");
  await page.clock.setFixedTime(new Date(dailyExamples[0].instant));
  await page.reload();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "81 Punkte",
  );
  await button(page, "Deine Wörter anzeigen").tap();
  expect(
    (await rowInk(page.getByRole("listitem").last())).accentedLetters,
  ).toBe("EE");
  await expect(button(page, "Wort prüfen")).toBeHidden();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).not.toContainText("Die Lösungen");
  await expect(page.getByRole("dialog")).toContainText("Das rote E");
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.reload();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();
});

test("keep a completed day from before the update when the corpus changes", async ({
  page,
}) => {
  await openAfterUpdate(page);
  for (const word of dailyExamples[1].solutions) await submit(page, word);
  await page.reload();
  const result = await openHistory(page);
  await expect(result.getByRole("option")).toHaveText([
    "10.04.2026",
    "29.03.2026",
  ]);
  const own = result.getByRole("button", { name: "Deine Wörter anzeigen" });
  await own.tap();
  const first = result.getByRole("listitem").first();
  await expect(first).toHaveText("ERNST+5");
  expect((await rowInk(first)).accentedLetters).toBe("S");
  const date = result.getByRole("combobox", { name: "Rätseltag" });
  await date.selectOption("29.03.2026");
  await expect(result.getByRole("list")).toHaveCount(0);
  await expect(result.getByRole("heading", { name: "Astrein!" })).toBeVisible();
  const player = result.getByRole("region", { name: "Du" });
  await expect(player).toContainText(/13\s*Wörter\s*81 Punkte\s*1 Isogramm$/);
  await expect(result.getByRole("region", { name: "Optimum" })).toContainText(
    /12\s*Wörter\s*80 Punkte\s*1 Isogramm$/,
  );
  await own.press("Enter");
  expect((await rowInk(first)).accentedLetters).toBe("E");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  await result.getByRole("button", { name: "Optimale Lösung anzeigen" }).tap();
  const last = result
    .getByRole("list", { name: "Optimale Lösung" })
    .getByRole("listitem")
    .last();
  await expect(last).toHaveText("WAREN+5");
  await date.press("Tab");
  const saved = result.getByRole("region", { name: "Gespeichertes Ergebnis" });
  await expect(saved).toBeFocused();
  await saved.press("End");
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(date).toBeInViewport({ ratio: 1 });

  await date.selectOption("10.04.2026");
  await expect(result.getByRole("list")).toHaveCount(0);
  await expect(player).toContainText(/12\s*Wörter\s*80 Punkte\s*1 Isogramm$/);
  await expect(
    result.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeInViewport({ ratio: 1 });

  for (const [width, height] of [
    [568, 320],
    [320, 400],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const totals = player.getByText(/Isogramm/);
    const spacing = await totals.evaluate((node) => {
      const { fontSize, lineHeight } = getComputedStyle(node);
      return parseFloat(lineHeight) / parseFloat(fontSize);
    });
    expect(spacing).toBeGreaterThanOrEqual(1.4);
    await expect(
      result.getByRole("button", { name: "Ergebnis teilen" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      result.getByRole("button", { name: "Schließen" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(date).toBeInViewport({ ratio: 1 });
    // Nearest-edge scrolling can leave half a pixel outside the saved result.
    await own.evaluate((button) =>
      button.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await expect(own).toBeInViewport({ ratio: 1 });
    const labelFits = await own.evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      const label = range.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      return (
        label.left >= box.left &&
        label.right <= box.right &&
        label.top >= box.top &&
        label.bottom <= box.bottom
      );
    });
    expect(labelFits).toBe(true);
    await own.tap();
    await expect(first).toHaveText("ERNST+5");
    await result.getByRole("button", { name: "Deine Wörter ausblenden" }).tap();
    await expect(first).toBeHidden();
    expect(await result.evaluate((node) => node.scrollWidth)).toBe(
      await result.evaluate((node) => node.clientWidth),
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test("ignore damaged and unfinished results without losing a new finish", async ({
  page,
}) => {
  const { instant, ...puzzle } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/");
  await page.evaluate((puzzle) => {
    const record = {
      v: 1,
      letters: puzzle.letters,
      center: puzzle.center,
      answers: puzzle.solutions,
      details: null,
    };
    localStorage.setItem("astrein.result.2026-03-27", "broken");
    for (const [date, changes] of [
      ["2026-03-24", { v: 2 }],
      ["2026-03-25", { v: 2, optimal: ["WASSER"] }],
      ["2026-03-26", { answers: ["ABCDEFGH".repeat(10)] }],
      ["2026-03-28", { answers: ["WASSER"] }],
      ["2026-03-29", { date: "2026-03-28" }],
      [puzzle.date, { details: { minutes: 1, events: "A" } }],
    ] as const)
      localStorage.setItem(
        `astrein.result.${date}`,
        JSON.stringify({ ...record, date, ...changes }),
      );
    localStorage.setItem(
      "astrein.daily",
      JSON.stringify({
        puzzle,
        answers: puzzle.solutions.slice(0, -1),
        elapsed: 90000,
        events: "AAAAAAAAAAA",
        draft: "",
      }),
    );
  }, puzzle);
  await page.goto("/?daily");
  await helpButton(page).tap();
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await button(page, "Schließen").tap();
  await submit(page, "WESTEN");
  await page.reload();
  const result = await openHistory(page);
  await expect(result.getByRole("option")).toHaveText(["10.04.2026"]);
  await expect(result.getByRole("region", { name: "Du" })).toContainText(
    /12\s*Wörter\s*80 Punkte\s*1 Isogramm$/,
  );
});

test("an older result keeps its words and share action without inventing an optimum", async ({
  page,
}) => {
  const { date, instant } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/");
  await page.evaluate(
    (record) => {
      localStorage.setItem(
        `astrein.result.${record.date}`,
        JSON.stringify(record),
      );
    },
    { ...sampleSpielzettel, date },
  );
  await page.goto("/?daily");
  async function checkLegacy(view: Locator) {
    await expect(view.getByRole("heading", { name: "Astrein!" })).toBeVisible();
    await expect(view.getByRole("region", { name: "Optimum" })).toHaveCount(0);
    await expect(
      view.getByRole("button", { name: /Optimale Lösung/ }),
    ).toHaveCount(0);
    await view.getByRole("button", { name: "Deine Wörter anzeigen" }).tap();
    await expect(view.getByRole("listitem").last()).toHaveText("WARTENS+10");
    await expect(view.getByText("Spielverlauf · 7 Min.")).toBeVisible();
    await view.getByRole("button", { name: "Ergebnis teilen" }).tap();
    await expect(
      page.getByRole("img", {
        name: /10.04.2026, 80 Punkte, 12 Wörter, 1 Isogramm/,
      }),
    ).toBeVisible();
    await button(page, "Zurück").tap();
  }
  await checkLegacy(page.getByRole("main"));
  await checkLegacy(await openHistory(page));
});
