import { expect, test } from "@playwright/test";
import { button, enter, firstTwelve, submit } from "./play-round.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("review only accepted words and return to the same draft by arrow or count", async ({
  page,
}) => {
  await expect(button(page, "0 Wörter")).toBeDisabled();
  for (const word of ["STRESS", "SSSS", "STRESS", "NEST"]) {
    await submit(page, word);
  }
  await enter(page, "WA");
  const count = button(page, "2 Wörter");
  const board = page.getByRole("group", { name: "Buchstaben" });
  const arrangement = await board.ariaSnapshot();
  await count.tap();
  await expect(count).toHaveAttribute("aria-expanded", "true");
  await expect(board).toBeHidden();
  await expect(page.getByRole("listitem")).toHaveText(["STRESS+6", "NEST+1"]);
  await expect(button(page, "Nächste Seite")).toBeHidden();
  await button(page, "Zurück zum Spiel").tap();
  await expect(count).toBeFocused();
  await expect(page.getByText("WA", { exact: true })).toBeVisible();
  await count.tap();
  await count.tap();
  await expect(count).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("list")).toBeHidden();
  expect(await board.ariaSnapshot()).toBe(arrangement);
  await expect(page.getByText("7 / 80", { exact: true })).toBeVisible();
  await submit(page, "RTENS");
  await expect(page.getByText("17 / 80", { exact: true })).toBeVisible();
});

test("keep finds reachable across the landscape layout change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 510 });
  await submit(page, "NEST");
  const count = button(page, "1 Wort");
  const find = page.getByRole("listitem");
  await expect(count).toBeDisabled();
  await expect(find).toBeInViewport();

  await page.setViewportSize({ width: 844, height: 509 });
  await expect(find).toBeHidden();
  await expect(count).toBeEnabled();
  await count.tap();
  await expect(find).toHaveText("NEST+1");
  await expect(find).toBeInViewport();
});

test("page through finds on a landscape phone at 200% and resume typing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  for (const word of firstTwelve.slice(0, 7)) await submit(page, word);
  await enter(page, "ST");
  await button(page, "7 Wörter").tap();

  const previous = button(page, "Vorige Seite");
  const next = button(page, "Nächste Seite");
  const announcement = page.getByRole("status", { name: "Wörterliste" });
  await expect(previous).toBeDisabled();
  await expect(announcement).toHaveText("Seite 1 von 2");
  const finds = page.getByRole("listitem");
  const first = await finds.allTextContents();
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  await next.press("Enter");
  await expect(announcement).toHaveText("Seite 2 von 2");
  await expect(next).toBeDisabled();
  expect([...first, ...(await finds.allTextContents())]).toEqual([
    "WASSER+6",
    "STERNWARTE+10",
    "STRASSEN+8",
    "RASEN+5",
    "TASSEN+6",
    "WESEN+5",
    "WESTEN+6",
  ]);
  await previous.tap();
  await expect(finds).toHaveText(first);
  await expect(announcement).toHaveText("Seite 1 von 2");
  await button(page, "Zurück zum Spiel").tap();
  await submit(page, "RESS");
  await expect(page.getByText("52 / 80", { exact: true })).toBeVisible();
});

test("keep finds beside tablet play and page a single-page result when text grows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  for (const word of firstTwelve) await submit(page, word);
  const board = await page
    .getByRole("group", { name: "Buchstaben" })
    .boundingBox();
  const list = await page
    .getByRole("list", { name: "Gefundene Wörter" })
    .boundingBox();
  if (!board || !list) throw new Error("Missing board or answer list");
  expect(list.x).toBeGreaterThan(board.x + board.width);
  await expect(button(page, "12 Wörter")).toBeDisabled();
  await submit(page, "WARTENS");

  const finds = page.getByRole("listitem");
  await expect(finds).toHaveCount(13);
  await expect(finds.first()).toHaveText("WASSER+6");
  await expect(finds.last()).toHaveText("WARTENS+10");
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  const previous = button(page, "Vorige Seite");
  await expect(previous).toBeHidden();
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  await expect(previous).toBeEnabled();
  await expect(finds.last()).toHaveText("WARTENS+10");
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  await previous.tap();
  await expect(finds.first()).toHaveText("WASSER+6");
});
