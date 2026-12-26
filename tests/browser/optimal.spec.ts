import { expect, test } from "@playwright/test";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import { button, optimalRows, submit } from "./play-round.ts";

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
  await expect(button(page, "Optimale Lösung anzeigen")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-03-30T22:01:00Z"));
  await submit(page, "WARNEST");
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeFocused();
  await expect(page.getByText("Dein Ergebnis · 30.03.2026")).toBeVisible();
  for (const name of ["Du", "Optimum"]) {
    const column = page.getByRole("region", { name, exact: true });
    await expect(column).toContainText(/7\s*Wörter\s*81 Punkte\s*2 Isogramme/);
  }
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await button(page, "Optimale Lösung anzeigen").tap();
  const solution = page.getByRole("list", { name: "Optimale Lösung" });
  await expect(solution.getByRole("listitem")).toHaveText(optimalRows);
});

test("inspect either word list independently after missing the optimum by one point", async ({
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
    /7\s*Wörter\s*80 Punkte\s*2 Isogramme/,
  );
  const own = page.getByRole("button", { name: /Deine Wörter/ });
  const best = page.getByRole("button", { name: /Optimale Lösung/ });
  for (const toggle of [own, best]) {
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAccessibleName(/anzeigen$/);
  }
  await expect(page.getByRole("list")).toHaveCount(0);
  await best.press("Enter");
  await expect(best).toHaveAccessibleName("Optimale Lösung ausblenden");
  await expect(best).toHaveAttribute("aria-expanded", "true");
  const solution = page.getByRole("list", { name: "Optimale Lösung" });
  await expect(solution.getByRole("listitem")).toHaveText(optimalRows);
  const marker = page.getByRole("img", { name: "Isogramm", exact: true });
  await expect(
    solution.getByRole("listitem").filter({ has: marker }),
  ).toHaveText(["WARNEST+10", "WARTENS+10"]);
  await own.tap();
  await expect(own).toHaveAccessibleName("Deine Wörter ausblenden");
  const played = page.getByRole("list", { name: "Deine Wörter" });
  await expect(played.getByRole("listitem").last()).toHaveText("TESTSTART+9");
  await expect(solution).toBeVisible();
  await best.press("Space");
  await expect(solution).toBeHidden();
  await expect(played).toBeVisible();
  await own.tap();
  await expect(played).toBeHidden();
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
  await expect(own).toContainText(/7\s*Wörter\s*81 Punkte\s*1 Isogramm$/);
  await expect(best).toContainText(/7\s*Wörter\s*81 Punkte\s*2 Isogramme$/);
  for (const column of [own, best]) {
    const lines = await column.getByText(/Isogramm/).evaluate((stats) => {
      const range = document.createRange();
      range.selectNodeContents(stats);
      const ink = [...range.getClientRects()].filter((rect) => rect.width);
      return new Set(ink.map((rect) => Math.round(rect.y))).size;
    });
    expect(lines).toBe(2);
  }
});
