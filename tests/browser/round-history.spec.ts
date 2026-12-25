import { expect, type Page, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { share } from "../share-example.ts";
import {
  button,
  cobalt,
  coral,
  draftInk,
  enter,
  helpButton,
  openHistory,
  pager,
  rowInk,
  submit,
} from "./play-round.ts";

test.use({ reducedMotion: "reduce", timezoneId: "America/Los_Angeles" });

test("review the complete result offline without disturbing today's draft", async ({
  page,
  context,
}) => {
  // The decoder's independently encoded example for 30 March.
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
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/?daily");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await button(page, "Schließen").tap();
  await context.setOffline(true);

  for (const answer of answers.slice(0, -1))
    await submit(page, answer.split("+")[0]);
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await submit(page, "WARTENS");
  await expect(page.getByText("80 / 80")).toBeVisible();

  await page.reload();
  await enter(page, "HAM", "H");
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  const result = await openHistory(page);
  await expect(result.getByRole("option")).toHaveText(["30.03.2026"]);
  await expect(result).toContainText("Ausgabe 1");
  await expect(result).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");
  await expect(result).toContainText("⠁⠂⠁⠁⠁⠁⠁ ⠁⠁⠁⠁⠁⠁⠁ ⠁⠁⠁⡉⠉⣶⡿");

  const { previous, next, announcement } = pager(page);
  await expect(announcement).toHaveText("Seite 1 von 2");
  const rows = result.getByRole("listitem");
  expect((await rowInk(rows.first())).accentedLetters).toBe("SS");
  const first = await rows.allTextContents();
  await next.press("Enter");
  await expect(announcement).toHaveText("Seite 2 von 2");
  await expect(previous).toBeFocused();
  expect([...first, ...(await rows.allTextContents())]).toEqual(answers);
  const sent = await page.evaluateHandle(() => {
    const calls: ShareData[] = [];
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
  expect(await sent.jsonValue()).toEqual([
    { text: share },
    { text: share },
    { text: share },
  ]);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(result).toContainText("Ausgabe 1");
  await expect(announcement).toHaveText("Seite 2 von 2");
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

  // The same edition and seven letters are also used on a day centered on E.
  await page.clock.setFixedTime(new Date(dailyExamples[0].instant));
  await page.reload();
  await enter(page, "WE", "E");
  const history = await openHistory(page);
  const water = await rowInk(history.getByRole("listitem").first());
  expect(water.accentedLetters).toBe("SS");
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
  await expect(page.getByText("80 / 80")).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await button(stale, "Letzten Buchstaben löschen").tap();
  await expect(stale.getByText("80 / 80")).toBeVisible();
  await page.reload();
  await expect(page.getByText("80 / 80")).toBeVisible();
  await expect(page.getByRole("listitem").last()).toHaveText("WESTEN+6");
  await expect(button(page, "Wort prüfen")).toBeHidden();
  const history = await openHistory(page);
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await expect(page.getByRole("region", { name: "Nachricht" })).toContainText(
    "80P · 12W · 1I",
  );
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
            edition: 0,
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

test("returning to a finished date keeps the original edition and the newer draft", async ({
  page,
}) => {
  await openAfterUpdate(page);
  await enter(page, "STER");
  await page.clock.setFixedTime(new Date(dailyExamples[0].instant));
  await page.reload();
  await expect(page.getByText("81 / 80")).toBeVisible();
  expect(
    (await rowInk(page.getByRole("listitem").last())).accentedLetters,
  ).toBe("EE");
  await expect(button(page, "Wort prüfen")).toBeHidden();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Ausgabe 0");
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
    "30.03.2026",
    "29.03.2026",
  ]);
  const first = result.getByRole("listitem").first();
  await expect(first).toHaveText("ERNST+5");
  expect((await rowInk(first)).accentedLetters).toBe("S");
  const date = result.getByRole("combobox", { name: "Rätseltag" });
  await date.selectOption("29.03.2026");
  expect((await rowInk(first)).accentedLetters).toBe("E");
  await expect(result).toContainText("Ausgabe 0");
  await expect(result).toContainText("81 Punkte · 13 Wörter · 1 Isogramm");
  // Length 13 of 14, skipping the ninth solution, gives rank 62,618,582,558.
  await expect(result).toContainText("⠁⠁⠁⠁⠁⠁⠁ ⠁⠁⠁⠁⠁⠁⠁ ⠁⠁⠏⣏⡱⡭⣛");

  await page.setViewportSize({ width: 844, height: 390 });
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const next = result.getByRole("button", { name: "Nächste Seite" });
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.press("Enter");
  await expect(result.getByRole("listitem").last()).toBeInViewport({
    ratio: 1,
  });
  await expect(date).toBeInViewport({ ratio: 1 });

  await date.selectOption("30.03.2026");
  await expect(result).toContainText("Ausgabe 1");
  await expect(result).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");

  const fingerprint = result.getByRole("region", { name: "Fingerabdruck" });
  for (const [width, height] of [
    [568, 320],
    [320, 400],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    if (width > height) await expect(next).toBeInViewport({ ratio: 1 });
    const totals = result.getByText("80 Punkte · 12 Wörter · 1 Isogramm");
    const spacing = await totals.evaluate((node) => {
      const { fontSize, lineHeight } = getComputedStyle(node);
      return parseFloat(lineHeight) / parseFloat(fontSize);
    });
    expect(spacing).toBeGreaterThanOrEqual(1.4);
    await fingerprint.scrollIntoViewIfNeeded();
    await expect(fingerprint).toBeVisible();
    await expect(fingerprint).toBeInViewport({ ratio: 0.99 });
    await expect(
      result.getByRole("button", { name: "Schließen" }),
    ).toBeInViewport({ ratio: 1 });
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
      ["2026-03-26", { answers: ["ABCDEFGH".repeat(10)] }],
      ["2026-03-28", { answers: ["WASSER"] }],
      ["2026-03-29", { date: "2026-03-28" }],
      [puzzle.date, { details: { minutes: 1, events: "A" } }],
    ] as const)
      localStorage.setItem(
        `astrein.result.${date}`,
        JSON.stringify({
          record: { ...record, date, ...changes },
          edition: 1,
          fingerprint: "⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⡉⠉⣶⡿",
        }),
      );
    localStorage.setItem(
      "astrein.daily",
      JSON.stringify({
        puzzle: { ...puzzle, edition: 1 },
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
  await expect(result.getByRole("option")).toHaveText(["30.03.2026"]);
  await expect(result).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");
});
