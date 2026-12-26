import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
  comparisonSpielzettel as comparison,
  sampleSpielzettel as sample,
} from "../spielzettel.ts";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import { button, enter, submit } from "./play-round.ts";

test.use({ hasTouch: true });

function link(record: unknown, route = 1) {
  return `/?runde=${route}#z=${gzipSync(JSON.stringify(record)).toString("base64url")}`;
}

test("a shared round opens without game data and reveals its words on request", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "fetch") requests.push(request.url());
  });
  await page.goto(link(sample));
  await expect(page.getByText("30.03.2026")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Astrein" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Roswitha" })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Punkte" }),
  ).toHaveJSProperty("value", 80);
  const main = page.getByRole("main");
  for (const total of [
    "80 Punkte",
    "12 Wörter",
    "1 Isogramm",
    "7 Minuten",
    "6× gemischt",
  ])
    await expect(main).toContainText(total);
  await expect(main).not.toContainText("WASSER");
  await expect(page.getByRole("list")).toHaveCount(0);
  await expect(button(page, "Wort prüfen")).toHaveCount(0);
  await button(page, "Wörter zeigen").press("Enter");
  await expect(
    page.getByRole("list", { name: "Gefundene Wörter" }).getByRole("listitem"),
  ).toHaveText([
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
  ]);
  expect(requests).toEqual([]);
});

test("leaving a shared result or a broken link preserves an existing draft", async ({
  page,
}) => {
  // Freeze playing time so leaving the draft does not advance its timer.
  await page.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
  await page.goto("/");
  const center = page.getByRole("button", { name: /Pflichtbuchstabe/ });
  await center.click();
  const draft = (await center.getAttribute("aria-label"))?.[0];
  const saved = () => page.evaluate(() => ({ ...localStorage }));
  const before = await saved();
  await page.goto(link(sample));
  await button(page, "Wörter zeigen").click();
  expect(await saved()).toEqual(before);
  await page.goto(link({ ...sample, v: 2 }));
  await expect(page.getByRole("alert")).toContainText("Originalbild");
  await expect(page.getByRole("list")).toHaveCount(0);
  expect(await saved()).toEqual(before);
  await page.getByRole("link", { name: "Zum eigenen Spiel" }).click();
  await expect(page.locator("#draft")).toHaveText(draft ?? "");
  await expect(page.getByText("0 / 80")).toBeVisible();
});

test("the event order is available only when recorded, with zero and missing details distinct", async ({
  page,
}) => {
  const main = page.getByRole("main");
  await page.goto(link(sample));
  await page.getByText("Spielverlauf", { exact: true }).click();
  await expect(main).toContainText(
    "Gemischt → 1. Wort → Gemischt → 2. Wort → Abgelehnt → 3. Wort → Doppelt",
  );
  await expect(main).not.toContainText("WASSER");
  await page.goto(
    link({
      ...sample,
      details: {
        minutes: 1,
        counts: { shuffles: 0, duplicates: 2, rejected: 3 },
      },
    }),
  );
  await expect(main).toContainText(
    "1 Minute · 0× gemischt · 2× doppelt · 3× abgelehnt",
  );
  await expect(main).toContainText("Nur Summen");
  await expect(page.getByText("Spielverlauf")).toBeHidden();
  await page.goto(
    link({ ...sample, details: null, answers: ["S".repeat(81)] }),
  );
  await expect(main).toContainText("81 Punkte");
  await expect(main).toContainText("Keine Rundendetails");
  await expect(main).not.toContainText("0× gemischt");
});

test("a scan shows the played totals without disclosing either list or the optimum", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "fetch") requests.push(request.url());
  });
  await page.goto(link(comparison, 2));
  const main = page.getByRole("main");
  await expect(
    page.getByRole("heading", { name: "Die Runde im Vergleich" }),
  ).toBeVisible();
  await expect(main).toContainText("Spielzettel · 30.03.2026");
  const played = page.getByRole("region", { name: "Gespielt", exact: true });
  for (const text of ["12 Wörter", "80 Punkte", "1 Isogramm"])
    await expect(played).toContainText(text, { useInnerText: true });
  await expect(main).toContainText(
    "7 Minuten · 6× gemischt · 3× doppelt · 3× abgelehnt",
  );
  const optimum = page.getByRole("region", { name: "Optimum" });
  await expect(optimum).toContainText("?");
  await expect(optimum).toContainText("Erst nach dem Aufdecken");
  const spoilers =
    /Perfekt gespielt|7\s*Wörter|81 Punkte|2 Isogramme|WASSER|STRASSENRENNEN/;
  await expect(main).not.toContainText(spoilers);
  expect(await main.ariaSnapshot()).not.toMatch(spoilers);
  await expect(page.getByRole("list")).toHaveCount(0);
  for (const label of ["Gespielte Wörter", "Optimale Lösung"])
    await expect(button(page, `${label} anzeigen`)).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  await expect(
    page.getByRole("link", { name: "Zum eigenen Spiel" }),
  ).toBeVisible();
  expect(requests).toEqual([]);
});

test("keyboard users can read played words first and cover the example without closing them", async ({
  page,
  browserName,
}) => {
  await page.goto(link(comparison, 2));
  const main = page.getByRole("main");
  const played = page.getByRole("list", { name: "Gespielte Wörter" });
  const optimal = page.getByRole("list", { name: "Optimale Lösung" });
  await button(page, "Gespielte Wörter anzeigen").press("Enter");
  await expect(button(page, "Gespielte Wörter ausblenden")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(played.getByRole("listitem")).toHaveCount(12);
  await expect(played.getByRole("listitem").first()).toContainText("WASSER+6");
  await expect(played.getByRole("listitem").last()).toContainText("WARTENS");
  const spoilers = /STRASSENRENNEN|7\s*Wörter|81 Punkte|2 Isogramme/;
  expect(await main.ariaSnapshot()).not.toMatch(spoilers);
  await expect(optimal).toHaveCount(0);
  // On macOS, Option-Tab includes buttons in WebKit’s keyboard navigation.
  await page.keyboard.press(
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab",
  );
  await expect(button(page, "Optimale Lösung anzeigen")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(button(page, "Optimale Lösung ausblenden")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const column = page.getByRole("region", { name: "Optimum" });
  for (const text of ["7 Wörter", "81 Punkte", "2 Isogramme"])
    await expect(column).toContainText(text, { useInnerText: true });
  await expect(column).not.toContainText("?");
  await expect(played).toBeVisible();
  await expect(optimal.getByRole("listitem")).toContainText(
    comparison.optimal.map((word) => new RegExp(word)),
  );
  await expect(optimal.getByRole("listitem").first()).toContainText("+14");
  await expect(optimal.getByLabel("Isogramm")).toHaveCount(2);
  await page.keyboard.press("Enter");
  await expect(column).toContainText("Erst nach dem Aufdecken");
  await expect(optimal).toHaveCount(0);
  expect(await main.ariaSnapshot()).not.toMatch(spoilers);
  await expect(played).toBeVisible();
});

test("touch can reveal the optimum first on a narrow phone with enlarged text and reopen the scan covered", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto(link(comparison, 2));
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  const played = page.getByRole("list", { name: "Gespielte Wörter" });
  const example = page.getByRole("list", { name: "Optimale Lösung" });
  for (const column of ["Gespielt", "Optimum"]) {
    const heading = page
      .getByRole("region", { name: column, exact: true })
      .getByRole("heading");
    const lines = await heading.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length;
    });
    expect(lines, column).toBe(1);
  }
  await button(page, "Optimale Lösung anzeigen").tap();
  await expect(played).toHaveCount(0);
  await expect(example).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("STERNWARTE");
  await button(page, "Gespielte Wörter anzeigen").tap();
  await expect(played).toBeVisible();
  await expect(example).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await button(page, "Gespielte Wörter ausblenden").tap();
  await expect(played).toHaveCount(0);
  await expect(example).toBeVisible();
  await expect(page.getByRole("region", { name: "Optimum" })).toContainText(
    "81 Punkte",
  );
  await page.reload();
  await expect(button(page, "Optimale Lösung anzeigen")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByRole("list")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Optimum" })).toContainText(
    "?",
  );
});

test("even a perfect scan and malformed comparisons leave the recipient's game and history intact", async ({
  page,
}) => {
  test.skip(
    process.env.ASTREIN_LIVE === "1",
    "Controlled local game data only",
  );
  await page.route("**/game.json", (route) =>
    route.fulfill({ json: exampleGame(dailyExamples[1]) }),
  );
  await page.clock.install({ time: new Date("2026-03-31T11:59:00Z") });
  await page.clock.pauseAt(new Date("2026-03-31T12:00:00Z"));
  await page.goto("/");
  await submit(page, "ERNST");
  await enter(page, "ST");
  await page.evaluate(
    (record) =>
      localStorage.setItem(
        `astrein.result.${record.date}`,
        JSON.stringify(record),
      ),
    sample,
  );
  const saved = () => page.evaluate(() => ({ ...localStorage }));
  const before = await saved();
  const perfect = { ...comparison, answers: comparison.optimal, details: null };
  await page.goto(link(perfect, 2));
  await expect(page.getByRole("region", { name: "Optimum" })).toContainText(
    "?",
  );
  await expect(page.getByRole("main")).not.toContainText("Perfekt gespielt");
  await button(page, "Optimale Lösung anzeigen").tap();
  expect(await saved()).toEqual(before);
  for (const bad of [
    link({ ...comparison, optimal: [] }, 2),
    link(comparison),
    link(sample, 2),
    link(comparison, 3),
  ]) {
    await page.goto(bad);
    await expect(page.getByRole("alert")).toContainText("Originalbild");
    await expect(page.getByRole("list")).toHaveCount(0);
    expect(await saved()).toEqual(before);
  }
  await page.getByRole("link", { name: "Zum eigenen Spiel" }).tap();
  await expect(page.locator("#draft")).toHaveText("ST");
  await expect(page.getByText("5 / 80")).toBeVisible();
  expect(await saved()).toEqual(before);
});
