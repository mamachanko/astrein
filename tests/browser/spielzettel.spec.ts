import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { sampleSpielzettel as sample } from "../spielzettel.ts";
import { button } from "./play-round.ts";

function link(record: unknown) {
  return `/?runde=1#z=${gzipSync(JSON.stringify(record)).toString("base64url")}`;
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
