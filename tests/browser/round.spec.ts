import { expect, type Page, test } from "@playwright/test";
import { expectedVersion } from "../pages.ts";
import {
  button,
  coral,
  draftInk,
  enter,
  firstTwelve,
  helpButton,
  paintedWord,
  seekDraft,
  submit,
  tile,
} from "./play-round.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("tap reusable letters on the board without a text field", async ({
  page,
}) => {
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
  await expect(page.getByText("0 Wörter")).toBeVisible();
  for (const letter of "WAESNRT")
    await expect(tile(page, letter)).toBeVisible();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await enter(page, "STRESS");
  await expect(page.getByText("STRESS", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(button(page, "Wort prüfen")).toBeEnabled();
});

const erase = "Letzten Buchstaben löschen";
const clear = "Ganzes Wort löschen";

test("each unhurried tap deletes one letter, and sliding off deletes none", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const remove = button(page, erase);
  const draft = page.locator("#draft");
  await enter(page, "STERNE");
  for (const left of ["STERN", "STER", "STE"]) {
    await remove.tap();
    await expect(draft).toHaveText(left);
    await page.clock.runFor(351);
    await expect(remove).toBeVisible();
  }

  await remove.hover();
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(draft).toHaveText("STE");

  await remove.hover();
  await page.mouse.down();
  await page.clock.runFor(2000);
  await page.mouse.up();
  await expect(draft).toHaveText("ST");
});

test("two rapid taps offer to clear the word until the offer lapses or a letter arrives", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const draft = page.locator("#draft");
  await enter(page, "STERNWARTE");
  await button(page, erase).tap();
  await expect(button(page, clear)).toHaveCount(0);
  await button(page, erase).tap();
  await expect(button(page, clear)).toBeVisible();
  await page.clock.runFor(701);
  await button(page, erase).tap();
  await expect(draft).toHaveText("STERNWA");

  await button(page, erase).tap();
  await expect(button(page, clear)).toBeVisible();
  await tile(page, "N").tap();
  await button(page, erase).tap();
  await expect(draft).toHaveText("STERNW");
});

for (const input of ["touch", "keyboard"] as const)
  test(`a third rapid press clears the word by ${input} while the paw wipes it away`, async ({
    page,
  }) => {
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);
    await enter(page, "STERNWARTE");
    const press = (name: string) =>
      input === "touch"
        ? button(page, name).tap()
        : button(page, name).press("Enter");
    await press(erase);
    await press(erase);
    // Let the remaining letters finish closing the gap.
    await seekDraft(page, 145);
    const before = await draftInk(page);
    await press(clear);
    await expect(button(page, erase)).toBeDisabled();
    await expect(button(page, "Wort prüfen")).toBeDisabled();

    const start = await paintedWord(page, 60);
    const wiping = await draftInk(page);
    expect(wiping).toHaveLength(before.length);
    for (const [i, letter] of wiping.entries())
      expect(Math.abs(letter.left - before[i].left)).toBeLessThan(1);
    const end = await paintedWord(page, 170);
    expect(start.paw).toBeGreaterThan(start.middle);
    expect(end.paw).toBeLessThan(end.middle);
    expect(end.ink).toBeLessThan(start.ink);

    await page.clock.runFor(251);
    await expect(page.locator("#draft")).toBeEmpty();
  });

test("a new letter interrupts the wipe", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const draft = page.locator("#draft");
  await enter(page, "WARTENS");
  await button(page, erase).tap();
  await button(page, erase).tap();
  await button(page, clear).tap();
  await expect(draft.locator(".reaction")).toHaveCount(1);
  await tile(page, "N").tap();
  await expect(draft.locator(".reaction")).toHaveCount(0);
  await page.clock.runFor(1000);
  await expect(draft).toHaveText("N");
});

test("clearing with reduced motion empties the draft at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await enter(page, "WARTENS");
  await button(page, erase).tap();
  await button(page, erase).tap();
  await button(page, clear).tap();
  await expect(page.locator("#draft")).toBeEmpty();
});

test("rapid taps that outlast the word never become a double tap to zoom", async ({
  page,
}) => {
  await enter(page, "ST");
  const box = await button(page, erase).boundingBox();
  if (!box) throw new Error("Missing Backspace");
  await page.evaluate(() => {
    addEventListener("touchend", (event) => {
      document.body.dataset.taps =
        (document.body.dataset.taps ?? "") +
        (event.defaultPrevented ? "x" : "o");
    });
  });
  for (let tap = 0; tap < 4; tap++)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#draft")).toBeEmpty();
  await expect(page.locator("body")).toHaveAttribute("data-taps", "xxxx");
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).touchAction,
    ),
  ).toBe("manipulation");
});

const outerPositions = (page: Page) =>
  Promise.all(
    Array.from("WAENRT", (letter) => tile(page, letter).boundingBox()),
  );

async function pauseShuffleClock(page: Page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

test.describe("touch", () => {
  test.use({ isMobile: true });
  test("holding the count does not open the list on release", async ({
    page,
  }) => {
    await submit(page, "WASSER");
    const count = button(page, "1 Wort");
    const box = await count.boundingBox();
    if (!box) throw new Error("Missing word count");
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    // Headless Chromium can emit a click even after a long touch.
    await page.waitForTimeout(750);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(count).toHaveAttribute("aria-expanded", "false");
    await count.tap();
    await expect(count).toHaveAttribute("aria-expanded", "true");
  });
});

async function touchMovingW(page: Page) {
  await pauseShuffleClock(page);
  await page.evaluate(() => {
    Math.random = () => 0.1;
  });
  await button(page, "Buchstaben mischen").tap();
  await page.clock.runFor(32);
  const box = await tile(page, "W").boundingBox();
  if (!box) throw new Error("Missing W");
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  });
  return touch;
}

test("a touch enters the original tile once even as another moves underneath", async ({
  page,
}) => {
  const touch = await touchMovingW(page);
  await page.clock.runFor(96);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.getByText("W", { exact: true })).toBeVisible();
});

test("cancelling a touch leaves the moving tile available by keyboard", async ({
  page,
}) => {
  const touch = await touchMovingW(page);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  await expect(page.locator("#draft")).toBeEmpty();
  await tile(page, "W").press("Enter");
  await expect(page.getByText("W", { exact: true })).toBeVisible();
});

test("repeated taps let the current shuffle finish and queue just one more", async ({
  page,
}) => {
  await pauseShuffleClock(page);
  await enter(page, "ST");
  const shuffle = button(page, "Buchstaben mischen");
  const center = await tile(page, "S").boundingBox();
  const start = await outerPositions(page);
  await shuffle.tap();
  await page.clock.runFor(96);
  const moving = await outerPositions(page);
  for (const box of moving) expect(start).not.toContainEqual(box);
  await shuffle.tap();
  await shuffle.tap();
  expect(await outerPositions(page)).toEqual(moving);
  expect(await tile(page, "S").boundingBox()).toEqual(center);
  await enter(page, "R");

  // The first shuffle has landed on the first frame after 200 ms.
  await page.clock.runFor(112);
  const first = await outerPositions(page);
  for (const box of first) expect(start).toContainEqual(box);

  // Press E as the second shuffle starts and release after it moves away.
  await tile(page, "E").hover();
  await page.mouse.down();
  await page.clock.runFor(80);
  for (const box of await outerPositions(page))
    expect(start).not.toContainEqual(box);
  expect(await tile(page, "S").boundingBox()).toEqual(center);
  await page.clock.runFor(80);
  await page.mouse.up();
  await expect(page.getByText("STRE", { exact: true })).toBeVisible();

  // At 448 ms the two 200 ms shuffles should both be over.
  await page.clock.runFor(80);
  const settled = await outerPositions(page);
  for (const [i, box] of settled.entries()) {
    expect(start).toContainEqual(box);
    expect(box).not.toEqual(first[i]);
  }
  await page.clock.runFor(200);
  expect(await outerPositions(page)).toEqual(settled);
});

test("turning on reduced motion settles an in-progress shuffle", async ({
  page,
}) => {
  await pauseShuffleClock(page);
  const start = await outerPositions(page);
  await button(page, "Buchstaben mischen").tap();
  await page.clock.runFor(96);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(16);
  for (const box of await outerPositions(page))
    expect(start).toContainEqual(box);
});

test("reduced motion moves all six outer letters immediately on every tap", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pauseShuffleClock(page);
  await enter(page, "ST");
  let before = await outerPositions(page);
  const center = await tile(page, "S").boundingBox();
  const board = await page
    .getByRole("group", { name: "Buchstaben" })
    .boundingBox();
  if (!center || !board) throw new Error("Missing center or board");
  expect(center.x + center.width / 2).toBeCloseTo(board.x + board.width / 2, 1);
  expect(center.y + center.height / 2).toBeCloseTo(
    board.y + board.height / 2,
    1,
  );
  for (let tap = 0; tap < 2; tap++) {
    await button(page, "Buchstaben mischen").tap();
    const after = await outerPositions(page);
    for (const [i, position] of after.entries()) {
      expect(before).toContainEqual(position);
      expect(position).not.toEqual(before[i]);
    }
    before = after;
  }
  expect(await tile(page, "S").boundingBox()).toEqual(center);
  await enter(page, "RESS");
  await expect(page.getByText("STRESS", { exact: true })).toBeVisible();
});

test("correct the same draft until it includes the required center", async ({
  page,
}) => {
  const message = page.getByRole("status");
  await submit(page, "WARTEN");
  await expect(message).toHaveText("Das S fehlt");
  await expect(page.getByText("WARTEN", { exact: true })).toBeVisible();
  await submit(page, "S");
  await expect(
    page.getByLabel("Eingabe").getByText("+10", { exact: true }),
  ).toBeVisible();
  await expect(message).toContainText("Isogramm");
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "10");
  await expect(page.getByText("1 Wort", { exact: true })).toBeVisible();
  await enter(page, "S");
  await expect(
    page.getByLabel("Eingabe").getByText("+10", { exact: true }),
  ).toBeHidden();
  await expect(page.locator("#draft")).toHaveText("S");
  expect((await draftInk(page))[0].color).toBe(coral);
});

test("forced colors show a contrasting focus ring inside every shuffled tile", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await button(page, "Buchstaben mischen").press("Enter");
  const foreground = await page.evaluate(
    () => getComputedStyle(document.documentElement).color,
  );
  for (const letter of [..."WAESNRT"].reverse()) {
    await page.keyboard.press("Shift+Tab");
    await expect(tile(page, letter)).toBeFocused();
    await expect(tile(page, letter)).toHaveCSS("background-color", foreground);
  }
});

test("keyboard players can start the next word immediately after scoring or rejection", async ({
  page,
}) => {
  await button(page, "Buchstaben mischen").press("Enter");
  await tile(page, "W").press("Enter");
  for (const rest of ["EST", "EST", "WWS"]) {
    for (const letter of rest) await tile(page, letter).press("Enter");
    await button(page, "Wort prüfen").press("Space");
    await expect(tile(page, "W")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Dein Wort, W");
  }
});

test("a duplicate clears the draft and keeps its notice and the first score", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const message = page.getByRole("status");
  await submit(page, "STRESS");
  await expect(tile(page, "W")).not.toBeFocused();
  const points = page.getByLabel("Eingabe").getByText("+6", { exact: true });
  await page.clock.fastForward(1399);
  await expect(points).toBeVisible();
  await page.clock.fastForward(1);
  await expect(points).toBeHidden();

  await submit(page, "STRESS");
  await expect(tile(page, "W")).not.toBeFocused();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(page.locator("#draft")).toBeEmpty();
  await page.clock.fastForward(2500);
  await expect(message).toBeInViewport({ ratio: 1 });
  await expect(message).toMatchAriaSnapshot("- status: Schon gefunden!");

  await enter(page, "S");
  await expect(message).toHaveText("Dein Wort, S");
  await expect(page.locator("#draft")).toHaveText("S");
  expect((await draftInk(page))[0].color).toBe(coral);
  await button(page, "Letzten Buchstaben löschen").tap();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "6");
  await button(page, "1 Wort").tap();
  await expect(page.getByRole("listitem")).toHaveText(["STRESS+6"]);
});

for (const [last, points, total, reducedMotion] of [
  ["STERN", 5, 80, "no-preference"],
  ["WARTENS", 10, 85, "no-preference"],
  ["WARTENS", 10, 85, "reduce"],
] as const) {
  const motion = reducedMotion === "reduce" ? "reduced" : "normal";
  test(`finish at ${total} and reveal the final answer with ${motion} motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion });
    for (const word of firstTwelve) await submit(page, word);
    await expect(page.getByText("75 / 80", { exact: true })).toBeVisible();
    const finds = page.getByRole("listitem");
    const announcement = page.getByRole("status", { name: "Wörterliste" });
    if (reducedMotion === "reduce") {
      await button(page, "12 Wörter").tap();
      await expect(finds).toHaveCount(12);
      await expect(announcement).toBeHidden();
      await button(page, "Zurück zum Spiel").tap();
    }

    await enter(page, last);
    const check = button(page, "Wort prüfen");
    if (reducedMotion === "reduce") await check.press("Enter");
    else await check.tap();
    await expect(page.getByRole("heading", { name: "Astrein!" })).toBeFocused();
    await expect(tile(page, "S")).toBeHidden();
    await expect(button(page, "Wort prüfen")).toBeHidden();
    const played = page.getByRole("region", { name: "Du" });
    await expect(played).toContainText(`${total} Punkte`);
    await expect(played).toContainText(/13\s*Wörter/);
    await expect(finds).toHaveCount(0);
    await button(page, "Wörter vergleichen").tap();
    const playedWords = page
      .getByRole("list", { name: "Deine Wörter" })
      .getByRole("listitem");
    await expect(playedWords).toHaveText([
      "WASSER+66",
      "STERNWARTE+1016",
      "STRASSEN+824",
      "RASEN+529",
      "TASSEN+635",
      "WESEN+540",
      "WESTEN+646",
      "STERNE+652",
      "TASTEN+658",
      "NESTER+664",
      "TESTEN+670",
      "ERNST+575",
      `${last}+${points}${total}`,
    ]);
    await playedWords.last().scrollIntoViewIfNeeded();
    await expect(playedWords.last()).toBeInViewport({ ratio: 1 });
  });
}

test("read the rules and return to the draft with larger text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 360 });
  await page.addStyleTag({ content: ":root { font-size: 200% }" });
  await enter(page, "ST");
  const help = helpButton(page);
  await help.tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("80 Punkte");
  await expect(dialog).toContainText("Isogramm");
  await expect(dialog).toContainText("ß");
  await expect(dialog.getByText(/Beim Neuladen beginnt/)).toBeVisible();
  await dialog.hover();
  await page.mouse.wheel(0, 10000);
  const end = dialog.getByText(expectedVersion(), { exact: true });
  await expect(end).toBeInViewport({ ratio: 1 });
  await page.mouse.wheel(0, 400);
  await page.mouse.wheel(0, -600);
  await expect(end).not.toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button(page, "Schließen")).toBeInViewport();
  await button(page, "Schließen").tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("ST", { exact: true })).toBeVisible();
});

for (const [width, height, size] of [
  [320, 400, 200],
  [320, 568, 100],
  [390, 844, 200],
  [568, 320, 100],
  [844, 390, 200],
  [820, 1180, 100],
  [1180, 820, 200],
]) {
  test(`steady board at ${width} × ${height} with ${size}% text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    const board = page.getByRole("group", { name: "Buchstaben" });
    const progress = page.getByRole("progressbar");
    const initial = await board.boundingBox();
    if (!initial) throw new Error("Missing board");
    await submit(page, "SSSS");
    await expect(page.getByRole("status")).toHaveText(
      "SSSS. Nicht in der Wortliste.",
    );
    const message = page.getByLabel("Eingabe").locator(".feedback");
    await expect(message).toHaveText("Nicht in der Wortliste");
    await expect(message).toBeInViewport({ ratio: 1 });
    const note = await message.boundingBox();
    if (!note) throw new Error("Missing correction");
    expect(
      note.y + note.height <= initial.y || note.x + note.width <= initial.x,
    ).toBeTruthy();
    expect(await board.boundingBox()).toEqual(initial);
    const bar = await progress.boundingBox();
    if (!bar) throw new Error("Missing progress");
    if (width > height && height < 510)
      expect(bar.x + bar.width).toBeLessThan(initial.x);
    if (width > height && height >= 510)
      expect(bar.x).toBeGreaterThan(initial.x + initial.width);
    await enter(page, "WASSERSTRASSEN");
    const word = page.locator("#draft");
    await expect(word).toHaveText("WASSERSTRASSEN");
    const box = await word.boundingBox();
    if (!box) throw new Error("Missing draft");
    await expect
      .poll(async () => {
        const ink = await draftInk(page);
        const left = ink[0];
        const right = ink[13];
        const rise = Math.min(left.y, right.y) - ink[6].y;
        return rise / (right.right - left.left);
      })
      .toBeGreaterThan(0.05);
    for (const mark of await draftInk(page)) {
      expect(mark.left).toBeGreaterThan(box.x);
      expect(mark.right).toBeLessThan(box.x + box.width);
      expect(mark.top).toBeGreaterThan(box.y);
      expect(mark.bottom).toBeLessThan(box.y + box.height);
    }
    await expect(word).toBeInViewport({ ratio: 1 });
    expect(
      await word.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    expect(await board.boundingBox()).toEqual(initial);
    for (const control of await page.getByRole("button").all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await button(page, "Wort prüfen").tap();
    const points = page.getByLabel("Eingabe").getByText("+14", { exact: true });
    await seekDraft(page, 500);
    await expect(points).toBeInViewport({ ratio: 1 });
    const answer = await draftInk(page);
    expect(answer).toHaveLength(14);
    const label = await points.boundingBox();
    if (!label) throw new Error("Missing points");
    expect(label.y).toBeGreaterThan(
      Math.max(...answer.map((mark) => mark.bottom)),
    );
    expect(
      label.y + label.height <= initial.y || label.x + label.width <= initial.x,
    ).toBe(true);
    expect(await board.boundingBox()).toEqual(initial);
  });
}
