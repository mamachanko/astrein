import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { expected, share } from "../share-example.ts";
import { button, enter, openHistory, submit } from "./play-round.ts";

test.use({ reducedMotion: "reduce" });

function denyWrites(prefix: string) {
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key.startsWith(prefix))
      throw new DOMException("Storage full", "QuotaExceededError");
    write.call(this, key, value);
  };
  return () => {
    Storage.prototype.setItem = write;
  };
}

test("warn about unsaved progress until the next successful save", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  await page.goto("/?daily");
  await submit(page, "WASSER");
  const warning = page.getByRole("alert");
  await expect(warning).toBeHidden();
  const restore = await page.evaluateHandle(denyWrites, "astrein.");
  await enter(page, "ST");
  await expect(warning).toContainText("Spielstand nicht gespeichert");
  await expect(warning).toContainText("Verlassen oder Neuladen");
  await button(page, "Wort prüfen").tap();
  await expect(page.getByRole("status")).toHaveText(
    "Mindestens vier Buchstaben",
  );
  await expect(warning).toBeInViewport({ ratio: 1 });
  await button(page, "Spielhilfe").tap();
  const help = page.getByRole("dialog");
  await expect(help).toContainText("Offline spielbar");
  await expect(help).toContainText("Spielstand nicht gespeichert");
  await expect(help).not.toContainText("Dein Spielstand bleibt");
  await button(page, "Schließen").tap();
  await restore.evaluate((allow) => allow());
  await enter(page, "E");
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(page.getByText("STE", { exact: true })).toBeVisible();
  await expect(page.getByText("6 / 80")).toBeVisible();
});

test("copy a finish missing from history and recover it from the saved round on reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(dailyExamples[1].instant));
  const blocked = await page.addInitScript(denyWrites, "astrein.result.");
  await page.goto("/?daily");
  for (const { word } of expected.answers) await submit(page, word);
  const warning = page.getByRole("alert");
  await expect(warning).toContainText("Ergebnis fehlt");
  await expect(warning).toBeInViewport({ ratio: 1 });
  await button(page, "Spielhilfe").tap();
  await expect(button(page, "Deine Ergebnisse")).toBeHidden();
  await expect(page.getByRole("dialog")).toContainText("Ergebnis fehlt");
  await button(page, "Schließen").tap();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await page.reload();
  await expect(warning).toContainText("Ergebnis fehlt");
  await button(page, "Ergebnis teilen").tap();
  const copied = await page.evaluateHandle(() => {
    const texts: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => texts.push(text) },
    });
    return texts;
  });
  await button(page, "Kopieren").tap();
  expect(await copied.jsonValue()).toEqual([share]);

  await blocked.dispose();
  await page.reload();
  await expect(page.getByText("80 / 80")).toBeVisible();
  await expect(warning).toBeHidden();
  const history = await openHistory(page);
  await expect(history).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");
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
  await expect(page.getByRole("region", { name: "Nachricht" })).toContainText(
    "80P · 12W · 1I",
  );
  await page.reload();
  await expect(page.getByText("6 / 80")).toBeVisible();
});
