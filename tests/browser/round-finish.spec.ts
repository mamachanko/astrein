import { expect, type Page, test } from "@playwright/test";
import {
  button,
  enter,
  firstTwelve,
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
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    /13\s*Wörter\s*85 Punkte/,
  );
  await expect(page.getByRole("list")).toHaveCount(0);
  const comparison = button(page, "Wörter vergleichen");
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await comparison.tap();
  await expect(
    page
      .getByRole("list", { name: "Deine Wörter" })
      .getByRole("listitem")
      .last(),
  ).toHaveText("WARTENS+1085");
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

test("the last word stands still until its points have filled the bar", async ({
  page,
}) => {
  await finishAt(page, 0.05, 500);
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await expect(page.getByText("85 / 80")).toBeVisible();
  const draft = page.locator("#draft");
  await expect(draft.getByText("+10")).toHaveCSS("opacity", "1");
  const highlighted = await paintedWord(page, 1250);
  await expect(draft.getByText("+10")).toHaveCSS("opacity", "0");
  expect(highlighted.paw).toBeNull();
  expect(highlighted.mint).toBeGreaterThan(highlighted.ink);
  await expect(draft).toHaveCSS("opacity", "1");
  await seekDraft(page, 1400);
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
  await finishAt(page, 0.05, 1570);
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
  await finishAt(page, draw, 1705);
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

for (const [i, effect] of [
  "Blende",
  "Fallen",
  "Fächer",
  "Welle",
  "Stapel",
  "Seite",
].entries()) {
  test(`${effect} clears the board before the result appears and never moves the logo`, async ({
    page,
  }) => {
    const logo = page.getByRole("img", { name: "Astrein" });
    const before = await logo.boundingBox();
    await finishAt(page, (i + 0.5) / 6, effect === "Blende" ? 1860 : 2076);
    const opacity = await page
      .locator("#finish")
      .evaluate((finish) => Number(getComputedStyle(finish).opacity));
    expect(opacity).toBeLessThan(0.05);
    const visible = await page.locator("#board button").evaluateAll(
      (tiles) =>
        tiles.filter((tile) => {
          const { top } = tile.getBoundingClientRect();
          return (
            top < innerHeight && Number(getComputedStyle(tile).opacity) > 0.05
          );
        }).length,
    );
    expect(visible).toBe(0);
    await finishAnimations(page);
    await expect(tile(page, "S")).toBeHidden();
    expect(await logo.boundingBox()).toEqual(before);
    await expectResult(page);
  });
}

test("reduced motion goes straight to the result", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await finishAt(page, 0.6, 0);
  await expectResult(page);
});

test("hidden lists ignore keyboard and touch until the finish is cancelled", async ({
  page,
}) => {
  await finishAt(page, 0.25, 1560);
  const own = button(page, "Wörter vergleichen");
  await own.press("Enter");
  await expect(page.getByRole("heading", { name: "Astrein!" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(own).not.toBeFocused();
  await own.tap({ force: true });
  await expect(own).toHaveAttribute("aria-expanded", "false");
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.cancel();
  });
  await expect(tile(page, "S")).toBeHidden();
  await own.press("Enter");
  await expect(button(page, "Wörter vergleichen")).toBeFocused();
  await expect(
    page.getByRole("list", { name: "Deine Wörter" }).getByRole("listitem"),
  ).toHaveCount(13);
});

test("turning on reduced motion interrupts a finish without losing the result", async ({
  page,
}) => {
  await finishAt(page, 0.25, 1560);
  await expect(tile(page, "S")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectResult(page);
});

test("turning the phone during a finish leaves the result usable in landscape", async ({
  page,
}) => {
  await finishAt(page, 0.75, 1560);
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
  test("replace the side list with the closed comparison without stealing focus", async ({
    page,
  }) => {
    // Larger text keeps the list on more than one page.
    await page.addStyleTag({ content: ":root {font-size: 150%}" });
    await expect(button(page, "Vorige Seite")).toBeEnabled();
    await finishAt(page, 0.25, 1560);
    await expect(tile(page, "S")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Astrein!" })).toBeFocused();
    await completeFinish(page);
  });
});

test.describe("landscape on a wide screen", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test("the bar still reaches both edges during the finish", async ({
    page,
  }) => {
    await finishAt(page, 0.05, 500);
    const bar = page.getByRole("progressbar");
    expect(
      await bar.evaluate((node) => {
        const { y, height } = node.getBoundingClientRect();
        return [1, innerWidth - 1].map(
          (x) => document.elementFromPoint(x, y + height / 2) === node,
        );
      }),
    ).toEqual([true, true]);
    await completeFinish(page);
  });
});

for (const [width, height] of [
  [568, 320],
  [1180, 820],
]) {
  test.describe(`landscape at ${width} × ${height}`, () => {
    test.use({ viewport: { width, height } });
    test("the logo and Roswitha slide to the result from where they were during play", async ({
      page,
    }) => {
      await finishAt(page, 0.05, 2200);
      const images = page.locator("#title img");
      const [playing, sliding] = await images.evaluateAll(async (images) => {
        const places = () =>
          images.map((image) => {
            const { x, y, width } = image.getBoundingClientRect();
            return [x, y, width];
          });
        const playing = places();
        for (const animation of document.getAnimations()) animation.finish();
        await new Promise(requestAnimationFrame);
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = 0;
        }
        return [playing, places()];
      });
      expect(playing).toHaveLength(2);
      for (const [i, place] of playing.entries())
        for (const [j, value] of place.entries())
          expect(sliding[i][j]).toBeCloseTo(value, 0);
      await completeFinish(page);
    });
  });
}

test.describe("landscape phone", () => {
  test.use({ viewport: { width: 568, height: 320 } });
  test("Seite keeps the final score unobstructed", async ({ page }) => {
    await finishAt(page, 0.95, 1400);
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
