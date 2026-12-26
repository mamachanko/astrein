import { expect, type Page, test } from "@playwright/test";
import {
  button,
  enter,
  firstTwelve,
  pager,
  paintedWord,
  seekDraft,
  tile,
} from "./play-round.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  for (const word of firstTwelve) {
    for (const letter of word) await tile(page, letter).press("Enter");
    await button(page, "Wort prüfen").press("Enter");
  }
  await enter(page, "WARTENS");
});

// Hold the browser's animation clock still while inspecting the visible board.
async function finishAt(page: Page, draw: number, time: number) {
  await button(page, "Wort prüfen").evaluate(
    (check, { draw, time }) => {
      Math.random = () => draw;
      (check as HTMLButtonElement).click();
      for (const animation of document.getAnimations()) {
        animation.pause();
        animation.currentTime = time;
      }
    },
    { draw, time },
  );
}

async function expectResult(page: Page) {
  await expect(tile(page, "S")).toBeHidden();
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await expect(page.getByText("85 / 80")).toBeVisible();
  await expect(button(page, "13 Wörter")).toBeVisible();
  await expect(page.getByRole("listitem").last()).toHaveText("WARTENS+10");
  const { previous, next } = pager(page);
  await previous.tap();
  await expect(next).toBeEnabled();
}

async function finishAnimations(page: Page) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
}

async function completeFinish(page: Page) {
  await finishAnimations(page);
  await expectResult(page);
}

test("the last highlight completes before the word and points fade together", async ({
  page,
}) => {
  await finishAt(page, 0.05, 235);
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await expect(page.getByText("85 / 80")).toBeVisible();
  const draft = page.locator("#draft");
  await expect(draft.getByText("+10")).toBeVisible();
  const highlighted = await paintedWord(page, 235);
  expect(highlighted.paw).toBeNull();
  expect(highlighted.mint).toBeGreaterThan(highlighted.ink);
  await seekDraft(page, 350);
  const opacity = await draft.evaluate((el) =>
    Number(getComputedStyle(el).opacity),
  );
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
  await completeFinish(page);
});

test("Blende fades the seven tiles in place and locks play at 85", async ({
  page,
}) => {
  const progress = page.getByRole("progressbar");
  const bar = await progress.boundingBox();
  const tiles = Array.from("WAESNRT", (letter) => tile(page, letter));
  const before = await Promise.all(tiles.map((button) => button.boundingBox()));
  await finishAt(page, 0.05, 270);
  await expect(page.getByText("85 / 80")).toBeVisible();
  expect(await progress.boundingBox()).toEqual(bar);
  for (const [i, button] of tiles.entries()) {
    await expect(button).toBeDisabled();
    expect(await button.boundingBox()).toEqual(before[i]);
    const opacity = await button.evaluate((node) =>
      Number(getComputedStyle(node).opacity),
    );
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  }
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(button(page, "Buchstaben mischen")).toBeDisabled();
  await completeFinish(page);
});

async function tileMotion(page: Page, letter: string, draw: number) {
  const moving = tile(page, letter);
  const before = await moving.boundingBox();
  await finishAt(page, draw, 405);
  await expect(moving).toBeVisible();
  const during = await moving.boundingBox();
  if (!before || !during) throw new Error("Missing tile");
  return { before, during };
}

test("Fallen drops the bottom tile", async ({ page }) => {
  const { before, during } = await tileMotion(page, "T", 0.25);
  expect(during.y).toBeGreaterThan(before.y);
  await completeFinish(page);
});

test("Fächer shrinks tiles towards the progress bar", async ({ page }) => {
  const { before, during } = await tileMotion(page, "W", 0.4);
  expect(during.y).toBeLessThan(before.y);
  expect(during.width).toBeLessThan(before.width);
  await completeFinish(page);
});

test("Welle tips the top tile on its edge", async ({ page }) => {
  const { before, during } = await tileMotion(page, "W", 0.6);
  expect(during.height).toBeLessThan(before.height / 2);
  expect(during.width).toBeGreaterThan(before.width * 0.9);
  await completeFinish(page);
});

test("Stapel lifts the bottom tile into the stack", async ({ page }) => {
  const { before, during } = await tileMotion(page, "T", 0.75);
  expect(during.y).toBeLessThan(before.y);
  expect(during.width).toBeCloseTo(before.width);
  await completeFinish(page);
});

test("Seite slides the tiles to the left", async ({ page }) => {
  const { before, during } = await tileMotion(page, "W", 0.95);
  expect(during.x).toBeLessThan(before.x);
  expect(during.y).toBeCloseTo(before.y);
  await completeFinish(page);
});

test("reduced motion goes straight to the result", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await finishAt(page, 0.6, 0);
  await expectResult(page);
});

test("hidden arrows ignore keyboard and touch until the finish is cancelled", async ({
  page,
}) => {
  const { previous, next, announcement } = pager(page);
  await finishAt(page, 0.25, 260);
  await previous.press("Enter");
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(previous).not.toBeFocused();
  await expect(next).not.toBeFocused();
  await previous.tap({ force: true });

  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.cancel();
  });
  await expect(tile(page, "S")).toBeHidden();
  await expect(announcement).toHaveText("Seite 2 von 2");
  await previous.press("Enter");
  await expect(announcement).toHaveText("Seite 1 von 2");
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(announcement).toHaveText("Seite 2 von 2");
  await expect(previous).toBeFocused();
});

test("turning on reduced motion interrupts a finish without losing the result", async ({
  page,
}) => {
  await finishAt(page, 0.25, 260);
  await expect(tile(page, "S")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectResult(page);
});

test("turning the phone during a finish leaves the result usable in landscape", async ({
  page,
}) => {
  await finishAt(page, 0.75, 260);
  await page.setViewportSize({ width: 568, height: 320 });
  await expectResult(page);
});

test("browsers without Web Animations still show the result", async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperty(Element.prototype, "animate", { value: undefined });
  });
  await button(page, "Wort prüfen").tap();
  await expectResult(page);
});

test.describe("landscape with the list beside play", () => {
  test.use({ viewport: { width: 844, height: 510 } });
  test("keep the pager usable throughout the finish without stealing focus", async ({
    page,
  }) => {
    const { previous, next, announcement } = pager(page);
    await expect(previous).toBeEnabled();
    await finishAt(page, 0.25, 260);
    await expect(tile(page, "S")).toBeVisible();
    // Activate without focusing, as on browsers that don't focus tapped buttons.
    await previous.dispatchEvent("click");
    await expect(announcement).toHaveText("Seite 1 von 2");
    await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
    await next.tap();
    await expect(announcement).toHaveText("Seite 2 von 2");
    await previous.press("Enter");
    await expect(next).toBeFocused();
    await finishAnimations(page);
    await expect(tile(page, "S")).toBeHidden();
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(announcement).toHaveText("Seite 2 von 2");
  });
});

test.describe("landscape phone", () => {
  test.use({ viewport: { width: 568, height: 320 } });
  test("Seite keeps the final score unobstructed", async ({ page }) => {
    await finishAt(page, 0.95, 345);
    const score = page.getByText("85 / 80");
    expect(
      await score.evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return node.contains(
          document.elementFromPoint(x + width / 2, y + height / 2),
        );
      }),
    ).toBe(true);
    await completeFinish(page);
  });
});
