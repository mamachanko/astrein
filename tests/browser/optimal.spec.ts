import { expect, test } from "@playwright/test";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import {
  button,
  comparisonLines,
  openHistory,
  optimalRows,
  pressTab,
  submit,
  switchApp,
} from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

const lookup = (word: string) => ({
  name: `${word}, Isogramm, im Duden suchen (neuer Tab)`,
  exact: true,
});

const high = [
  "STRASSENRENNEN",
  "WASSERSTRASSE",
  "WESTERNSTARS",
  "RASTSTAETTEN",
];
const original = [
  ...high,
  "WARNEST",
  "WARTENS",
  "STERNWARTE",
  "ENTERTASTE",
  "TESTSTART",
];

test("finish against the original dictionary after a download and Berlin midnight", async ({
  page,
}) => {
  let corpus = original;
  await page.route("**/game.json", (route) =>
    route.fulfill({ json: { ...exampleGame(dailyExamples[1]), corpus } }),
  );
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:00Z"));
  await page.goto("/");
  await submit(page, "STERNWARTE");
  corpus = original.slice(1);
  await page.reload();
  for (const word of [...high, "WARTENS"]) await submit(page, word);
  await button(page, "6 Wörter").tap();
  const finds = page.getByRole("list", { name: "Gefundene Wörter" });
  await expect(finds).toContainText("WARTENS");
  await expect(finds.getByRole("link")).toHaveCount(0);
  await button(page, "Zurück zum Spiel").tap();
  await expect(page.getByText("Optimum")).toHaveCount(0);
  await expect(button(page, "Wörter vergleichen")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-03-30T22:01:00Z"));
  await submit(page, "WARNEST");
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeFocused();
  for (const name of ["Du", "Optimum"]) {
    const column = page.getByRole("region", { name, exact: true });
    await expect(column).toContainText(/7\s*Wörter\s*81 Punkte/);
  }
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await expect(page.getByRole("link", { name: /Duden/ })).toHaveCount(0);
  await button(page, "Wörter vergleichen").tap();
  const solution = page.getByRole("list", { name: "Optimale Lösung" });
  const played = page.getByRole("list", { name: "Deine Wörter" });
  for (const list of [played, solution]) {
    await expect(list.getByRole("link")).toHaveCount(2);
    for (const word of ["WARTENS", "WARNEST"]) {
      const link = list.getByRole("link", lookup(word));
      await expect(link).toHaveText(word);
      await expect(link.getByRole("img", { name: "Isogramm" })).toBeVisible();
    }
  }
  await expect(played.getByRole("listitem").first()).toHaveText(
    "STERNWARTE+1010",
  );
  await expect(solution.getByRole("listitem")).toHaveText(
    optimalRows.map((row, i) => row + [14, 27, 39, 51, 61, 71, 81][i]),
  );
  // It holds both isograms, so none are left to list.
  await expect(page.getByRole("list", { name: /Isogramm/ })).toHaveCount(0);
});

test("look up PHOENIX only on activation and return to the same word", async ({
  page,
  context,
  browserName,
}) => {
  const searches: { url: string; referer?: string }[] = [];
  await context.route(/https?:\/\/([\w-]+\.)*duden\.de\//, (route) => {
    const request = route.request();
    searches.push({ url: request.url(), referer: request.headers().referer });
    return route.fulfill({ contentType: "text/html", body: "Keine Treffer" });
  });
  const corpus = [16, 17, 18, 19].map((length) => "O".repeat(length));
  corpus.push("PHOENIX");
  await page.clock.install({ time: new Date("2026-03-30T21:59:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T21:59:59Z"));
  await page.route("**/game.json", (route) =>
    route.fulfill({
      json: {
        ...exampleGame(dailyExamples[1]),
        pool: [{ letters: "EHINOPX", center: "O" }],
        corpus,
      },
    }),
  );
  await page.goto("/");
  for (const word of corpus) await submit(page, word, "O");
  const toggle = button(page, "Wörter vergleichen");
  const links = page.getByRole("link", lookup("PHOENIX"));
  await toggle.press("Enter");
  await expect(links).toHaveCount(2);
  await toggle.press("Enter");
  await expect(links).toHaveCount(0);
  await pressTab(page, browserName);
  await expect(button(page, "Ergebnis teilen")).toBeFocused();
  await toggle.press("Enter");
  await pressTab(page, browserName);
  const word = links.first();
  await expect(word).toBeFocused();
  await expect(word).toBeInViewport({ ratio: 1 });
  expect(searches).toEqual([]);
  const position = await word.boundingBox();
  expect(position?.height).toBeGreaterThanOrEqual(24);
  const mark = word.getByRole("img", { name: "Isogramm" });
  for (const activate of [
    () => page.keyboard.press("Enter"),
    () => word.tap(),
    () => mark.tap(),
  ]) {
    const opened = context.waitForEvent("page");
    await activate();
    const tab = await opened;
    await expect(tab.getByText("Keine Treffer")).toBeVisible();
    expect(await tab.evaluate(() => window.opener)).toBeNull();
    expect(context.pages()).toHaveLength(2);
    expect(searches.splice(0)).toEqual([
      {
        url: "https://www.duden.de/suchen/dudenonline/phoenix",
        referer: undefined,
      },
    ]);
    await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
    await switchApp(page, "hidden");
    await page.clock.fastForward(1000);
    await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
    await switchApp(page, "visible");
    await tab.close();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await word.boundingBox()).toEqual(position);
  }
  await button(page, "Heutiges Rätsel öffnen").tap();
  await expect(button(page, "Wort prüfen")).toBeVisible();
});

test("compare both word lists after missing the optimum by one point", async ({
  page,
}) => {
  await page.route("**/game.json", (route) =>
    route.fulfill({
      json: { ...exampleGame(dailyExamples[1]), corpus: original },
    }),
  );
  await page.goto("/");
  for (const word of [...high, "WARTENS", "WARNEST", "TESTSTART"])
    await submit(page, word);
  await expect(page.getByRole("heading", { name: "Astrein!" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    /7\s*Wörter\s*80 Punkte/,
  );
  const comparison = button(page, "Wörter vergleichen");
  const solution = page.getByRole("list", { name: "Optimale Lösung" });
  const played = page.getByRole("list", { name: "Deine Wörter" });
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await expect(solution).toBeHidden();
  await expect(played).toBeHidden();
  const label = page.getByText("Wörter vergleichen", { exact: true });
  await expect(label).toBeVisible();
  await label.tap();
  await expect(played).toBeVisible();
  await expect(solution).toBeVisible();
  await label.tap();
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await expect(solution).toBeHidden();
  const header = await comparison.boundingBox();
  if (!header) throw new Error("Missing score header");
  await comparison.tap({
    position: { x: header.width * 0.75, y: header.height / 2 },
  });
  await expect(comparison).toHaveAttribute("aria-expanded", "true");
  await expect(solution.getByRole("listitem")).toHaveText(
    optimalRows.map((row, i) => row + [14, 27, 39, 51, 61, 71, 81][i]),
  );
  const marker = page.getByRole("img", { name: "Isogramm", exact: true });
  await expect(
    solution.getByRole("listitem").filter({ has: marker }),
  ).toHaveText(["WARNEST+1061", "WARTENS+1071"]);
  await expect(played.getByRole("listitem").last()).toHaveText("TESTSTART+980");
  const scores = [
    { list: played, totals: [14, 27, 39, 51, 61, 71, 80] },
    { list: solution, totals: [14, 27, 39, 51, 61, 71, 81] },
  ];
  const trackWidths: number[] = [];
  for (const { list, totals } of scores) {
    const meters = list.getByRole("meter", { name: "Laufender Punktestand" });
    await expect(meters).toHaveCount(totals.length);
    for (const [index, total] of totals.entries()) {
      const meter = meters.nth(index);
      await expect(meter).toHaveJSProperty("value", total);
      await expect(meter).toHaveJSProperty("max", 81);
      await expect(meter).toBeVisible();
      const track = await meter.boundingBox();
      if (!track) throw new Error("Missing running score track");
      expect(track.width).toBeGreaterThan(0);
      trackWidths.push(track.width);
    }
  }
  expect(Math.max(...trackWidths) - Math.min(...trackWidths)).toBeLessThan(1);

  await comparison.tap({
    position: { x: header.width * 0.25, y: header.height / 2 },
  });
  await expect(solution).toBeHidden();
  await expect(played).toBeHidden();
  await comparison.press("Space");
  await expect(solution).toBeVisible();
  await expect(played).toBeVisible();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
});

test("one fewer isogram breaks a tie at 81 points and stays aligned at 200% text", async ({
  page,
}) => {
  await page.route("**/game.json", (route) =>
    route.fulfill({
      json: { ...exampleGame(dailyExamples[1]), corpus: original },
    }),
  );
  await page.goto("/");
  for (const word of [...high, "WARTENS", "STERNWARTE", "ENTERTASTE"])
    await submit(page, word);
  await expect(page.getByRole("heading", { name: "Astrein!" })).toBeFocused();
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const own = page.getByRole("region", { name: "Du" });
  const best = page.getByRole("region", { name: "Optimum" });
  await expect(own).toContainText(/7\s*Wörter\s*81 Punkte$/);
  await expect(best).toContainText(/7\s*Wörter\s*81 Punkte$/);
  await page.evaluate(() => document.fonts.ready);
  const played = await comparisonLines(own, "7");
  expect(played.count).toHaveLength(1);
  expect(played.stats).toHaveLength(1);
  expect(await comparisonLines(best, "7")).toEqual(played);
});

// Not all of these are German. The game only knows the list it is given.
const fiveIsograms = ["STRAWEN", "WARNEST", "WARTENS", "WENSTAR", "WRASTEN"];

test("isograms missing from the optimum follow it and stay with the saved result", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/game.json", (route) =>
    route.fulfill({
      json: {
        ...exampleGame(dailyExamples[1]),
        corpus: [...high, ...fiveIsograms, "ENTERTASTE", "TESTSTART"],
      },
    }),
  );
  await page.goto("/");
  for (const word of [...high, "WRASTEN", "ENTERTASTE", "TESTSTART"])
    await submit(page, word);
  const comparison = "Wörter vergleichen";
  await button(page, comparison).tap();
  const others = page.getByRole("list", { name: "Weitere Isogramme" });
  // The player found WRASTEN, but the optimum does without it.
  await expect(others.getByRole("listitem")).toHaveText(["WENSTAR", "WRASTEN"]);
  await expect(others.getByRole("img", { name: "Isogramm" })).toHaveCount(2);
  await expect(others.getByRole("link", lookup("WENSTAR"))).toBeVisible();
  await expect(page.getByRole("link", lookup("WRASTEN"))).toHaveCount(2);
  await expect(page.getByText("Weitere Isogramme je +10")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Optimale Lösung" }).getByRole("listitem"),
  ).toHaveCount(7);
  for (const size of [100, 200]) {
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    // The card clips what does not fit, so the page alone cannot tell.
    const card = page.locator(".comparison");
    expect(await card.evaluate((node) => node.scrollWidth)).toBe(
      await card.evaluate((node) => node.clientWidth),
    );
  }
  await button(page, comparison).tap();
  await expect(others).toBeHidden();

  await page.unroute("**/game.json");
  await page.route("**/game.json", (route) =>
    route.fulfill({ json: exampleGame(dailyExamples[1]) }),
  );
  await page.reload();
  const history = await openHistory(page);
  await history.getByRole("button", { name: comparison }).tap();
  for (const [list, word, term] of [
    ["Deine Wörter", "WRASTEN", "wrasten"],
    ["Optimale Lösung", "STRAWEN", "strawen"],
    ["Weitere Isogramme", "WENSTAR", "wenstar"],
  ]) {
    const saved = history.getByRole("list", { name: list });
    await expect(saved.getByRole("link", lookup(word))).toHaveAttribute(
      "href",
      `https://www.duden.de/suchen/dudenonline/${term}`,
    );
  }
  await expect(
    history
      .getByRole("list", { name: "Weitere Isogramme" })
      .getByRole("listitem"),
  ).toHaveText(["WENSTAR", "WRASTEN"]);

  // A result from before Astrein kept them, then one with damaged words.
  for (const isograms of [undefined, ["WARTENS", "WASSER"], "WARTENS"]) {
    await page.evaluate((isograms) => {
      for (const [key, value] of Object.entries(localStorage))
        if (key.startsWith("astrein.result."))
          localStorage.setItem(
            key,
            JSON.stringify({ ...JSON.parse(value), isograms }),
          );
    }, isograms);
    await page.reload();
    await button(page, comparison).tap();
    await expect(
      page.getByRole("list", { name: "Optimale Lösung" }),
    ).toBeVisible();
    await expect(page.getByRole("list", { name: /Isogramm/ })).toHaveCount(0);
  }
});

const long = [15, 16, 17, 18, 19].map((length) => "S".repeat(length));

for (const { optimum, isograms, label, points } of [
  { optimum: long, isograms: ["WARTENS"], label: "Isogramm", points: "+10" },
  {
    optimum: long,
    isograms: ["WARNEST", "WARTENS"],
    label: "Isogramme",
    points: "je +10",
  },
  {
    optimum: [...high, "STRAWEN", "WARNEST", "WARTENS"],
    isograms: ["WENSTAR"],
    label: "Weiteres Isogramm",
    points: "+10",
  },
])
  test(`the optimum is followed by ${label} ${points}`, async ({ page }) => {
    await page.route("**/game.json", (route) =>
      route.fulfill({
        json: {
          ...exampleGame(dailyExamples[1]),
          corpus: [...optimum, ...isograms],
        },
      }),
    );
    await page.goto("/");
    for (const word of optimum) await submit(page, word);
    await button(page, "Wörter vergleichen").tap();
    await expect(
      page
        .getByRole("list", { name: label, exact: true })
        .getByRole("listitem"),
    ).toHaveText(isograms);
    await expect(
      page.getByText(`${label} ${points}`, { exact: true }),
    ).toBeVisible();
  });
