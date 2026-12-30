import { expect, test } from "@playwright/test";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import {
  button,
  comparisonLines,
  openHistory,
  optimalRows,
  submit,
} from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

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
  await button(page, "Wörter vergleichen").tap();
  const solution = page.getByRole("list", { name: "Optimale Lösung" });
  await expect(solution.getByRole("listitem")).toHaveText(
    optimalRows.map((row, i) => row + [14, 27, 39, 51, 61, 71, 81][i]),
  );
  // It holds both isograms, so none are left to list.
  await expect(page.getByRole("list", { name: /Isogramm/ })).toHaveCount(0);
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
