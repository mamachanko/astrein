import { expect, test } from "@playwright/test";
import { dailyExamples, wartensOptimal } from "../daily-examples.ts";
import { sampleSpielzettel } from "../spielzettel.ts";
import {
  button,
  denyWrites,
  enter,
  helpButton,
  openHistory,
  submit,
  switchApp,
  tile,
} from "./play-round.ts";

test.use({ reducedMotion: "reduce" });

test("warn about unsaved progress until the next successful save", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  const warning = page.getByRole("alert");
  await expect(warning).toBeHidden();
  const restore = await page.evaluateHandle(denyWrites, "astrein.");
  await enter(page, "WART");
  await expect(warning).toContainText("Spielstand nicht gespeichert");
  await expect(warning).toContainText("Verlassen oder Neuladen");
  await button(page, "Wort prüfen").tap();
  await expect(page.getByRole("status")).toHaveText("Das S fehlt");
  await expect(warning).toBeInViewport({ ratio: 1 });
  await helpButton(page).tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("Offline spielbar");
  await expect(help).toContainText("Spielstand nicht gespeichert");
  await expect(help).not.toContainText("Dein Spielstand bleibt");
  await button(page, "Schließen").tap();
  await restore.evaluate((allow) => allow());
  await enter(page, "E");
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(page.getByText("WARTE", { exact: true })).toBeVisible();
  await expect(page.getByText("6 / 80")).toBeVisible();
});

test("help tracks save status changes while it stays open", async ({
  page,
}) => {
  const now = new Date(dailyExamples[1].instant);
  await page.clock.install({ time: new Date(now.getTime() - 60000) });
  await page.clock.pauseAt(now);
  await page.goto("/?daily");
  await enter(page, "WASSER");
  const restore = await page.evaluateHandle(denyWrites, "astrein.");
  await button(page, "Wort prüfen").tap();
  await helpButton(page).tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("Spielstand nicht gespeichert");
  await restore.evaluate((allow) => allow());
  await page.clock.fastForward(1400);
  await expect(help).toContainText("Dein Spielstand bleibt");
  await expect(help).not.toContainText("Spielstand nicht gespeichert");
  await button(page, "Schließen").tap();
  await expect(page.getByRole("alert")).toBeHidden();

  await page.reload();
  await expect(page.getByText("6 / 80")).toBeVisible();
  await submit(page, "STERNE");
  await helpButton(page).tap();
  await expect(help).toContainText("Dein Spielstand bleibt");
  await page.evaluate(denyWrites, "astrein.");
  await page.clock.fastForward(1400);
  await expect(help).toContainText("Spielstand nicht gespeichert");
  await expect(help).not.toContainText("Dein Spielstand bleibt");
  await button(page, "Schließen").tap();
  await expect(page.getByRole("alert")).toContainText(
    "Spielstand nicht gespeichert",
  );
});

test("share a finish missing from history and recover it from the saved round on reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  const blocked = await page.addInitScript(denyWrites, "astrein.result.");
  await page.goto("/?daily");
  for (const word of sampleSpielzettel.answers) await submit(page, word);
  const warning = page.getByRole("alert");
  await expect(warning).toContainText("Ergebnis fehlt");
  await expect(warning).toContainText("Teile");
  await button(page, "Wörter vergleichen").tap();
  await expect(
    page
      .getByRole("list", { name: "Optimale Lösung" })
      .getByRole("listitem")
      .first(),
  ).toHaveText("WARTENS+1010");
  await expect(warning).toBeInViewport({ ratio: 1 });
  await helpButton(page).tap();
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await expect(page.getByRole("dialog")).toContainText("Ergebnis fehlt");
  await button(page, "Schließen").tap();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await page.reload();
  await expect(warning).toContainText("Ergebnis fehlt");
  const download = page.waitForEvent("download");
  await button(page, "Ergebnis teilen").tap();
  expect((await download).suggestedFilename()).toBe("Astrein-2026-04-10.png");
  await blocked.dispose();
  await page.reload();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await expect(warning).toBeHidden();
  const history = await openHistory(page);
  for (const name of ["Du", "Optimum"])
    await expect(history.getByRole("region", { name })).toContainText(
      /12\s*Wörter\s*80 Punkte$/,
    );
});

test("losing storage access mid-round keeps play and sharing available until reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  await page.evaluate(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage blocked", "SecurityError");
      },
    });
  });
  await enter(page, "ST");
  await expect(page.getByText("ST", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(
    "Spielstand nicht gespeichert",
  );
  await submit(page, "ERNE");
  await expect(page.getByText("12 / 80")).toBeVisible();
  for (const word of dailyExamples[1].solutions)
    if (word !== "WASSER" && word !== "STERNE") await submit(page, word);
  await expect(page.getByRole("alert")).toContainText("Ergebnis fehlt");
  await button(page, "Ergebnis teilen").tap();
  await expect(
    page.getByRole("img", { name: /80 Punkte, 12 Wörter, 1 Isogramm/ }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("6 / 80")).toBeVisible();
});

test("keep tiles separate and the final answer readable above a save warning", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.setViewportSize({ width: 320, height: 400 });
  await page.addInitScript(denyWrites, "astrein.");
  await page.goto("/?daily");
  for (const size of [100, 200]) {
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    const top = await tile(page, "A").boundingBox();
    const center = await tile(page, "S").boundingBox();
    if (!top || !center) throw new Error("Missing tiles");
    expect(top.y + top.height).toBeLessThanOrEqual(center.y);
  }

  for (const word of sampleSpielzettel.answers) await submit(page, word);
  await expect(page.getByRole("alert")).toContainText("Ergebnis fehlt");
  await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("region", { name: "Optimum" })).toContainText(
    "80 Punkte",
  );
  await button(page, "Wörter vergleichen").tap();
  const last = page
    .getByRole("list", { name: "Deine Wörter" })
    .getByRole("listitem")
    .last();
  await expect(last).toHaveText("WARTENS+1080");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
});

for (const [width, height, size] of [
  [844, 510, 200],
  [800, 600, 200],
  [700, 600, 150],
]) {
  test(`Roswitha and the points fit above a save warning at ${width} × ${height} with ${size}% text`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
    await page.setViewportSize({ width, height });
    await page.addInitScript(denyWrites, "astrein.");
    await page.goto("/?daily");
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await submit(page, "WASSER");
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    const dog = await page.getByRole("img", { name: "Roswitha" }).boundingBox();
    const bar = await page.getByRole("progressbar").boundingBox();
    const points = await page
      .getByLabel("Eingabe")
      .getByText("+6", { exact: true })
      .boundingBox();
    if (!dog || !bar || !points) throw new Error("Missing dog, bar or points");
    expect(dog.y + dog.height).toBeLessThanOrEqual(bar.y);
    const tiles = await page
      .locator("#board .hex")
      .evaluateAll((tiles) =>
        Math.min(...tiles.map((tile) => tile.getBoundingClientRect().top)),
      );
    expect(points.y + points.height).toBeLessThanOrEqual(tiles);
  });
}

test("save the board, answers and qualifying events in play order", async ({
  page,
}) => {
  const { instant, date, letters, center, solutions } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/?daily");
  await button(page, "Buchstaben mischen").tap();
  await submit(page, "WARE");
  await submit(page, "SS");
  await expect(page.getByRole("status")).toHaveText(
    "WARESS. Nicht in der Wortliste.",
  );
  await page.reload();
  await expect(page.getByLabel("Eingabe")).toHaveText("");
  await submit(page, "WASSER");
  await page.reload();
  await button(page, "Buchstaben mischen").tap();
  await submit(page, "WASSER");
  await button(page, "Buchstaben mischen").tap();
  await button(page, "Buchstaben mischen").tap();
  for (const word of solutions) if (word !== "WASSER") await submit(page, word);
  await button(page, "Wörter vergleichen").tap();
  const duration = button(page, "Spielverlauf, 1 Minute");
  await expect(duration).toHaveAttribute("aria-expanded", "false");
  const own = page.getByRole("list", { name: "Deine Wörter" });
  const optimum = page.getByRole("list", { name: "Optimale Lösung" });
  const best = optimum.getByRole("listitem").first();
  const secondGroup = button(
    page,
    "Spielzüge: Gemischt, Doppelt, Gemischt, Gemischt",
  );
  await expect(button(page, "Spielzüge: Gemischt, Abgelehnt")).toBeHidden();
  const top = await best.evaluate(
    (row) => row.getBoundingClientRect().top + scrollY,
  );
  await duration.press("Space");
  await expect(duration).toHaveAttribute("aria-expanded", "true");
  await expect(duration).toBeInViewport();
  await expect(
    own.getByRole("listitem").nth(0).getByRole("button"),
  ).toHaveAccessibleName("Spielzüge: Gemischt, Abgelehnt");
  await expect(
    own.getByRole("listitem").nth(1).getByRole("button"),
  ).toHaveAccessibleName("Spielzüge: Gemischt, Doppelt, Gemischt, Gemischt");
  expect(
    await best.evaluate((row) => row.getBoundingClientRect().top + scrollY),
  ).toBe(top);
  await secondGroup.press("Enter");
  await expect(secondGroup).toHaveAttribute("aria-expanded", "true");
  const labels = own.getByRole("list", { name: "Spielzüge" });
  await expect(labels.getByRole("listitem")).toHaveText([
    "Gemischt",
    "Doppelt",
    "Gemischt",
    "Gemischt",
  ]);
  await secondGroup.press("Enter");
  await expect(labels).toBeHidden();
  await expect(secondGroup).toHaveAttribute("aria-expanded", "false");
  await secondGroup.press("Space");
  await expect(labels).toBeVisible();
  await duration.tap();
  await expect(secondGroup).toBeHidden();
  await expect(optimum).toBeVisible();
  await duration.tap();
  await expect(labels).toBeHidden();
  await expect(secondGroup).toHaveAttribute("aria-expanded", "false");
  const history = await page.evaluate(() => ({ ...localStorage }));
  expect(JSON.stringify(history)).not.toContain("WARESS");
  expect(JSON.parse(history[`astrein.result.${date}`])).toEqual({
    v: 2,
    date,
    letters,
    center,
    answers: ["WASSER", ...solutions.filter((word) => word !== "WASSER")],
    optimal: wartensOptimal,
    isograms: ["WARTENS"],
    details: { minutes: 1, events: "MRAMDMMAAAAAAAAAAA" },
  });
});

test("round visible playing time once across an app switch and reload", async ({
  page,
}) => {
  const { instant, date, solutions } = dailyExamples[1];
  const start = new Date(instant);
  await page.clock.install({ time: new Date(start.getTime() - 60000) });
  await page.clock.pauseAt(start);
  await page.goto("/?daily");
  await page.clock.fastForward(240000);
  await button(page, "Buchstaben mischen").tap();
  await page.clock.fastForward(75000);
  await switchApp(page, "hidden");
  await page.clock.fastForward(300000);
  await switchApp(page, "visible");
  await page.clock.fastForward(180000);
  await enter(page, "ER");
  await page.clock.fastForward(80000);
  await page.reload();
  await page.clock.fastForward(120000);
  await submit(page, "NST");
  for (const word of solutions.slice(1)) await submit(page, word);
  await page.clock.fastForward(600000);
  await page.reload();
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  const saved = await page.evaluate(
    (date) => JSON.parse(localStorage[`astrein.result.${date}`]),
    date,
  );
  expect(saved.details.minutes).toBe(3);
});

test("ignore incompatible saves without deleting other storage", async ({
  page,
}) => {
  const { instant, ...puzzle } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/");
  await page.evaluate(
    ({ puzzle, answers }) => {
      localStorage.setItem("other", "untouched");
      localStorage.setItem(
        "astrein.daily",
        JSON.stringify({
          puzzle,
          answers: ["ERNST"],
          draft: "STER",
        }),
      );
      localStorage.setItem(
        `astrein.result.${puzzle.date}`,
        JSON.stringify({
          date: puzzle.date,
          answers,
          score: 80,
        }),
      );
    },
    { puzzle, answers: sampleSpielzettel.answers },
  );
  await page.goto("/?daily");
  await expect(page.getByText("0 / 80", { exact: true })).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await helpButton(page).tap();
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await button(page, "Schließen").tap();
  await submit(page, "WASSER");
  await expect(page.getByText("6 / 80")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("other"))).toBe(
    "untouched",
  );
});
