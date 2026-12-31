import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import { dailyExamples } from "../daily-examples.ts";
import {
  comparisonSpielzettel,
  olderDictionarySpielzettel,
  sampleSpielzettel,
} from "../spielzettel.ts";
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
  switchApp,
  tile,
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
      /12\s*Wörter\s*80 Punkte$/,
    );
  await expect(result.getByRole("list")).toHaveCount(0);
  const comparison = result.getByRole("button", {
    name: "Wörter vergleichen",
  });
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await comparison.press("Enter");
  await expect(comparison).toHaveAttribute("aria-expanded", "true");
  const solution = result.getByRole("list", { name: "Optimale Lösung" });
  await expect(solution.getByRole("listitem").first()).toHaveText(
    "WARTENS+1010",
  );
  await expect(solution.getByRole("img", { name: "Isogramm" })).toHaveCount(1);
  await expect(
    result.getByRole("link", { name: /WARTENS.*Duden/ }),
  ).toHaveCount(2);
  const rows = result
    .getByRole("list", { name: "Deine Wörter" })
    .getByRole("listitem");
  expect((await rowInk(rows.first())).accentedLetters).toBe("SS");
  await expect(rows).toHaveText(
    answers.map(
      (answer, i) =>
        answer + [6, 16, 24, 30, 35, 41, 47, 53, 59, 65, 70, 80][i],
    ),
  );
  await comparison.press("Space");
  await expect(solution).toBeHidden();
  await expect(rows.first()).toBeHidden();
  await comparison.press("Enter");
  await expect(result.getByText("1 Min.", { exact: true })).toBeVisible();
  await expect(
    result.getByRole("button", { name: /Spielverlauf/ }),
  ).toHaveCount(0);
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
  const files = () =>
    sent.evaluate((calls) => calls.map(({ files }) => files?.[0].name));
  const file = "Astrein-2026-04-10.png";
  await open.press("Enter");
  await expect.poll(files).toEqual([file]);
  await open.tap();
  await expect.poll(files).toEqual([file, file]);
  await expect(result.getByRole("status").first()).toBeEmpty();
  await open.tap();
  await expect.poll(files).toEqual([file, file, file]);
  await expect(comparison).toHaveAttribute("aria-expanded", "true");
  await expect(rows.last()).toHaveText("WARTENS+1080");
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
  await history.getByRole("button", { name: "Wörter vergleichen" }).tap();
  const water = await rowInk(history.getByRole("listitem").first());
  expect(water.accentedLetters).toBe("SS");
});

function storeResults(records: Spielzettel[]) {
  for (const record of records)
    localStorage.setItem(
      `astrein.result.${record.date}`,
      JSON.stringify(record),
    );
}

async function lookUpSavedWord(page: Page) {
  const context = page.context();
  await context.route("https://www.duden.de/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "WARTENS" }),
  );
  await page.clock.setFixedTime(new Date("2026-04-10T21:59:59Z"));
  await page.addInitScript(storeResults, [
    comparisonSpielzettel,
    { ...olderDictionarySpielzettel, date: "2026-04-09" },
  ]);
  await page.goto("/?daily");
  const history = await openHistory(page);
  const date = history.getByRole("combobox");
  await date.selectOption("30.03.2026");
  const toggle = history.getByRole("button", { name: "Wörter vergleichen" });
  await toggle.tap();
  const word = history
    .getByRole("list", { name: "Deine Wörter" })
    .getByRole("link", { name: /WARTENS.*Duden/ });
  await word.scrollIntoViewIfNeeded();
  const position = await word.boundingBox();
  const opened = context.waitForEvent("page");
  await word.tap();
  const tab = await opened;
  await expect(tab.getByText("WARTENS")).toBeVisible();
  return { tab, date, toggle, word, position };
}

test("returning from Duden after Berlin midnight keeps the selected result in place", async ({
  page,
}) => {
  const { tab, date, toggle, word, position } = await lookUpSavedWord(page);
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
  await switchApp(page, "hidden");
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await switchApp(page, "visible");
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  await tab.close();
  await expect(date).toHaveValue("30.03.2026");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(await word.boundingBox()).toEqual(position);

  await switchApp(page, "hidden");
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("continuing in Astrein after opening a background lookup allows normal rollover", async ({
  page,
}) => {
  const { tab } = await lookUpSavedWord(page);
  await page.keyboard.press("Escape");
  await switchApp(page, "hidden");
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
  await tab.close();
});

test("returning from Duden picks up a draft changed in another tab", async ({
  page,
  context,
}) => {
  const { tab } = await lookUpSavedWord(page);
  await switchApp(page, "hidden");
  const other = await context.newPage();
  await other.goto("/?daily");
  await enter(other, "STER");
  await switchApp(page, "visible");
  await expect(page.getByText("STER", { exact: true })).toBeVisible();
  await tab.close();
});

test("history fits both scores, long words and many shuffles at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.addInitScript(storeResults, [
    {
      ...comparisonSpielzettel,
      details: {
        minutes: 7,
        events: "M".repeat(22) + comparisonSpielzettel.details.events,
      },
    },
    { ...olderDictionarySpielzettel, date: "2026-03-29" },
  ]);
  await page.goto("/?daily");
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const history = await openHistory(page);
  await page.evaluate(() => document.fonts.ready);

  const own = history.getByRole("region", { name: "Du", exact: true });
  const best = history.getByRole("region", { name: "Optimum" });
  const played = await comparisonLines(own, "12");
  expect(played.count).toHaveLength(1);
  expect(played.stats).toHaveLength(1);
  expect(await comparisonLines(best, "7")).toEqual(played);

  await history.getByRole("button", { name: "Wörter vergleichen" }).tap();
  const optimum = history.getByRole("list", { name: "Optimale Lösung" });
  const firstWord = optimum.getByRole("listitem").first();
  const duration = history.getByRole("button", {
    name: "Spielverlauf, 7 Minuten",
  });
  const firstGroup = history
    .getByRole("button", { name: /Spielzüge: Gemischt/ })
    .first();
  await duration.tap();
  await expect(duration).toBeInViewport();
  await firstGroup.tap();
  await expect(
    history.getByRole("list", { name: "Spielzüge" }).getByRole("listitem"),
  ).toHaveCount(23);
  const saved = history.getByRole("region", { name: "Gespeichertes Ergebnis" });
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(firstWord).toHaveText("STRASSENRENNEN+1414");
    await firstWord.scrollIntoViewIfNeeded();
    await expect(firstWord).toBeInViewport();
    expect(await saved.evaluate((node) => node.scrollWidth)).toBe(
      await saved.evaluate((node) => node.clientWidth),
    );
    await expect(
      history.getByRole("button", { name: "Ergebnis teilen" }),
    ).toBeInViewport();
  }
  await history.getByRole("combobox").selectOption("29.03.2026");
  await expect(optimum).toBeHidden();
  await history.getByRole("button", { name: "Wörter vergleichen" }).tap();
  await expect(firstWord).toHaveText("WASSERSTRASSE+1313");
  await expect(
    history.getByRole("button", { name: /Spielverlauf/ }),
  ).toHaveCount(0);
  await expect(history.getByText(/Min\./)).toHaveCount(0);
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
  await button(page, "Wörter vergleichen").tap();
  await expect(
    page
      .getByRole("list", { name: "Deine Wörter" })
      .getByRole("listitem")
      .last(),
  ).toHaveText("WESTEN+680");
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
  await button(page, "Wörter vergleichen").tap();
  expect(
    (
      await rowInk(
        page
          .getByRole("list", { name: "Deine Wörter" })
          .getByRole("listitem")
          .last(),
      )
    ).accentedLetters,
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
  const own = result.getByRole("button", {
    name: "Wörter vergleichen",
  });
  await own.tap();
  const first = result.getByRole("listitem").first();
  await expect(first).toHaveText("ERNST+55");
  expect((await rowInk(first)).accentedLetters).toBe("S");
  const date = result.getByRole("combobox", { name: "Rätseltag" });
  await date.selectOption("29.03.2026");
  await expect(result.getByRole("list")).toHaveCount(0);
  await expect(result.getByRole("heading", { name: "Astrein!" })).toBeVisible();
  const player = result.getByRole("region", { name: "Du" });
  await expect(player).toContainText(/13\s*Wörter\s*81 Punkte$/);
  await expect(result.getByRole("region", { name: "Optimum" })).toContainText(
    /12\s*Wörter\s*80 Punkte$/,
  );
  await own.press("Enter");
  expect((await rowInk(first)).accentedLetters).toBe("E");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addStyleTag({ content: ":root {font-size: 200%}" });

  const last = result
    .getByRole("list", { name: "Optimale Lösung" })
    .getByRole("listitem")
    .last();
  await expect(last).toHaveText("WAREN+580");
  await date.press("Tab");
  const saved = result.getByRole("region", { name: "Gespeichertes Ergebnis" });
  await expect(saved).toBeFocused();
  // The final player word can be visible while the keyboard scroll is still moving.
  const endScroll = await saved.evaluateHandle((panel) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    panel.addEventListener("scrollend", () => resolve(), { once: true });
    return { promise };
  });
  await saved.press("End");
  await endScroll.evaluate(({ promise }) => promise);
  await expect(
    result
      .getByRole("list", { name: "Deine Wörter" })
      .getByRole("listitem")
      .last(),
  ).toBeInViewport({ ratio: 1 });
  await last.evaluate((row) =>
    row.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(date).toBeInViewport({ ratio: 1 });

  await date.selectOption("10.04.2026");
  await expect(result.getByRole("list")).toHaveCount(0);
  await expect(player).toContainText(/12\s*Wörter\s*80 Punkte$/);
  await expect(
    result.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeInViewport({ ratio: 1 });

  const label = own.getByText("Wörter vergleichen");
  async function tapComparisonLabel() {
    const { x, y, touchAreaIsClear } = await label.evaluate((node) => {
      node.scrollIntoView({ block: "center", behavior: "instant" });
      const range = document.createRange();
      range.selectNodeContents(node);
      const text = range.getBoundingClientRect();
      const x = text.left + text.width / 2;
      const y = text.top + text.height / 2;
      // Hit-test a 44px square around the text, just inside its edges.
      const offsets = [-21.9, 0, 21.9];
      const button = node.closest('[role="button"]');
      const touchAreaIsClear = offsets.every((dx) =>
        offsets.every((dy) =>
          button?.contains(document.elementFromPoint(x + dx, y + dy)),
        ),
      );
      return { x, y, touchAreaIsClear };
    });
    expect(touchAreaIsClear, "44px touch area around the label").toBe(true);
    await expect(label).toBeInViewport({ ratio: 1 });
    await page.touchscreen.tap(x, y);
  }

  for (const [width, height] of [
    [568, 320],
    [320, 400],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const totals = player.getByText(/Punkte/);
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
    await tapComparisonLabel();
    await expect(first).toHaveText("ERNST+55");
    await tapComparisonLabel();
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
    /12\s*Wörter\s*80 Punkte$/,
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
    {
      ...sampleSpielzettel,
      date,
      details: {
        minutes: 7,
        counts: { shuffles: 3, duplicates: 1, rejected: 1 },
      },
    },
  );
  await page.goto("/?daily");
  async function checkLegacy(view: Locator) {
    await expect(view.getByRole("heading", { name: "Astrein!" })).toBeVisible();
    await expect(view.getByRole("region", { name: "Optimum" })).toHaveCount(0);
    await expect(
      view.getByRole("button", { name: /Optimale Lösung/ }),
    ).toHaveCount(0);
    await view
      .getByRole("button", { name: "Deine Wörter", exact: true })
      .getByText("Deine Wörter", { exact: true })
      .tap();
    await expect(view.getByRole("listitem").last()).toHaveText("WARTENS+1080");
    await expect(
      view.getByRole("link", { name: /WARTENS.*Duden/ }),
    ).toHaveAttribute(
      "href",
      "https://www.duden.de/suchen/dudenonline/wartens",
    );
    const duration = view.getByRole("button", {
      name: "Spielverlauf, 7 Minuten",
    });
    await expect(duration).toHaveAttribute("aria-expanded", "false");
    await duration.tap();
    await expect(
      view.getByText("3× gemischt · 1× doppelt · 1× abgelehnt"),
    ).toBeVisible();
    await expect(view.getByRole("button", { name: /Spielzüge/ })).toHaveCount(
      0,
    );
    await view.getByRole("button", { name: "Ergebnis teilen" }).tap();
    await expect(
      view.getByRole("img", {
        name: /10.04.2026, 80 Punkte, 12 Wörter, 1 Isogramm/,
      }),
    ).toBeVisible();
  }
  await checkLegacy(page.getByRole("main"));
  await checkLegacy(await openHistory(page));
});
