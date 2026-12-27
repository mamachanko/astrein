import { expect, test } from "@playwright/test";
import {
  button,
  cobalt,
  coral,
  draftInk,
  enter,
  firstTwelve,
  pager,
  rowInk,
  submit,
} from "./play-round.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("review only accepted words and return to the same draft by arrow or count", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(button(page, "0 Wörter")).toBeDisabled();
  for (const word of ["STRESS", "SSSS", "STRESS", "NEST"]) {
    await submit(page, word);
  }
  await enter(page, "WA");
  const count = button(page, "2 Wörter");
  const board = page.getByRole("group", { name: "Buchstaben" });
  const arrangement = await board.ariaSnapshot();
  const draft = await draftInk(page);
  await count.tap();
  await expect(count).toHaveAttribute("aria-expanded", "true");
  await expect(board).toBeHidden();
  await expect(page.getByRole("listitem")).toHaveText(["STRESS+6", "NEST+1"]);
  await expect(pager(page).next).toBeHidden();
  await button(page, "Zurück zum Spiel").tap();
  await expect(count).toBeFocused();
  expect(await draftInk(page)).toEqual(draft);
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

  const { previous, next, announcement } = pager(page);
  await expect(previous).toBeDisabled();
  await expect(announcement).toHaveText("Seite 1 von 2");
  const finds = page.getByRole("listitem");
  const first = await finds.allTextContents();
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  await next.press("Enter");
  await expect(announcement).toHaveText("Seite 2 von 2");
  await expect(next).toBeDisabled();
  await expect(previous).toBeFocused();
  expect([...first, ...(await finds.allTextContents())]).toEqual([
    "WASSER+6",
    "STERNWARTE+10",
    "STRASSEN+8",
    "RASEN+5",
    "TASSEN+6",
    "WESEN+5",
    "WESTEN+6",
  ]);
  await page.keyboard.press("Enter");
  await expect(finds).toHaveText(first);
  await expect(announcement).toHaveText("Seite 1 von 2");
  await expect(previous).toBeDisabled();
  await expect(next).toBeFocused();
  await button(page, "Zurück zum Spiel").tap();
  await submit(page, "RESS");
  await expect(page.getByText("52 / 80", { exact: true })).toBeVisible();
});

test("keep finds beside tablet play and read the inline result when text grows", async ({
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

  await button(page, "Du und Optimum vergleichen").tap();
  const finds = page
    .getByRole("list", { name: "Deine Wörter" })
    .getByRole("listitem");
  await expect(finds).toHaveCount(13);
  await expect(finds.first()).toHaveText("WASSER+66");
  await expect(finds.last()).toHaveText("WARTENS+1085");
  await finds.last().scrollIntoViewIfNeeded();
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  const { previous } = pager(page);
  await expect(previous).toBeHidden();
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  await expect(previous).toBeHidden();
  await expect(finds.last()).toHaveText("WARTENS+1085");
  await finds.last().scrollIntoViewIfNeeded();
  await expect(finds.last()).toBeInViewport({ ratio: 1 });
  await finds.first().scrollIntoViewIfNeeded();
  await expect(finds.first()).toBeInViewport({ ratio: 1 });
});

test("the curved draft becomes a straight word with coral center letters and aligned points", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1180, height: 820 });
  await enter(page, "WASSER");
  const ink = await draftInk(page);
  expect(ink[2].y).toBeLessThan(ink[0].y - 5);
  await button(page, "Wort prüfen").press("Enter");
  await submit(page, "STRESS");
  const rows = page.getByRole("listitem");
  await expect(rows).toHaveText(["WASSER+6", "STRESS+6"]);
  await expect(rows.first()).toMatchAriaSnapshot("- listitem: WASSER +6");
  const water = await rowInk(rows.first());
  const stress = await rowInk(rows.last());
  expect(water.marks.map((mark) => mark.color)).toEqual([
    cobalt,
    cobalt,
    coral,
    coral,
    cobalt,
    cobalt,
    cobalt,
    cobalt,
  ]);
  expect(stress.accentedLetters).toBe("SSS");
  for (const word of [water.marks, stress.marks]) {
    const bottoms = word.map((mark) => mark.bottom);
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(0.1);
    expect(new Set(word.map((mark) => mark.background))).toEqual(
      new Set(["rgba(0, 0, 0, 0)"]),
    );
    expect(word.every((mark) => mark.font.includes("system-ui"))).toBe(true);
  }
  expect(water.marks.at(-1)?.right).toBeCloseTo(
    stress.marks.at(-1)?.right ?? 0,
    0,
  );
});
