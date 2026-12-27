import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  button,
  cobalt,
  draftInk,
  enter,
  paintedWord,
  seekDraft,
  submit,
  tile,
} from "./play-round.ts";

const fontSize = (target: Locator) =>
  target.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));

for (const [width, height] of [
  [320, 400],
  [320, 568],
  [568, 320],
  [540, 520],
]) {
  test(`the missing-center correction and draft grow without overlap at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const board = page.getByRole("group", { name: "Buchstaben" });
    const start = await board.boundingBox();
    await submit(page, "WART");
    const message = page.getByLabel("Eingabe").getByRole("status");
    await expect(message).toMatchAriaSnapshot("- status: Das S fehlt");
    const score = page.getByText("0 / 80");
    const word = page.getByText("WART", { exact: true });
    const normal = await fontSize(message);
    const normalScore = await fontSize(score);
    const [normalInk] = await draftInk(page);
    const normalDraft = await fontSize(word);
    await page.addStyleTag({ content: ":root {font-size: 200%}" });
    expect(await fontSize(score)).toBeGreaterThan(normalScore);
    expect(await fontSize(word)).toBeGreaterThan(normalDraft);
    const enlarged = await fontSize(message);
    expect(enlarged).toBeGreaterThan(normal);
    const bar = await page.getByRole("progressbar").boundingBox();
    const [draft] = await draftInk(page);
    expect(draft.bottom - draft.top).toBeGreaterThan(
      normalInk.bottom - normalInk.top,
    );
    const note = await message.boundingBox();
    if (!bar || !draft || !note || !start) throw new Error("Missing feedback");
    if (width < height)
      expect(draft.top).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(note.y).toBeGreaterThanOrEqual(draft.bottom);
    expect(
      note.y + note.height <= start.y || note.x + note.width <= start.x,
    ).toBe(true);
    await submit(page, "SS");
    await expect(message).toHaveText("WARTSS. Nicht in der Wortliste.");
    const rejection = page.getByLabel("Eingabe").locator(".feedback");
    await expect(rejection).toHaveText("Nicht in der Wortliste");
    const notice = await rejection.boundingBox();
    if (!notice) throw new Error("Missing notice");
    expect(notice.height).toBeLessThan(enlarged * 2.5);
    await expect(rejection).toBeInViewport({ ratio: 1 });
    expect(await board.boundingBox()).toEqual(start);
  });
}

test("the checkmark looks pressed and submits only from four letters", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const check = button(page, "Wort prüfen");
  const message = page.getByLabel("Eingabe").getByRole("status");
  async function pressCheck() {
    await check.hover();
    const before = await check.screenshot();
    await page.mouse.down();
    const pressed = await check.screenshot();
    await page.mouse.up();
    return { before, pressed };
  }

  await enter(page, "WAR");
  await expect(check).toBeDisabled();
  const disabled = await pressCheck();
  expect(disabled.pressed).toEqual(disabled.before);
  await expect(message).toHaveText("Dein Wort, W A R");

  await enter(page, "T");
  await expect(check).toBeEnabled();
  const enabled = await pressCheck();
  expect(enabled.pressed).not.toEqual(enabled.before);
  await expect(message).toHaveText("Das S fehlt");

  await button(page, "Letzten Buchstaben löschen").tap();
  await expect(check).toBeDisabled();
  expect(await check.screenshot()).toEqual(disabled.before);
});

test("the missing-center correction keeps the cobalt arc editable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await enter(page, "WARTENS");
  await button(page, "Letzten Buchstaben löschen").tap();
  await button(page, "Wort prüfen").tap();
  await expect(page.getByRole("status")).toHaveText("Das S fehlt");
  await expect(page.locator("#draft")).toHaveText("WARTEN");
  const ink = await draftInk(page);
  expect(new Set(ink.map((mark) => mark.color))).toEqual(new Set([cobalt]));
  expect(ink[2].y).toBeLessThan(ink[0].y);
  await submit(page, "S");
  await expect(page.getByLabel("Eingabe").getByText("+10")).toBeVisible();
  expect(await draftInk(page)).toHaveLength(7);
});

async function waitForDraftToSettle(page: Page) {
  await expect
    .poll(() =>
      page
        .locator("#draft")
        .evaluate((node) => node.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
}

async function pauseEditAt(control: Locator, time: number) {
  await control.evaluate((button, time) => {
    const draft = document.querySelector("#draft");
    if (!(button instanceof HTMLButtonElement) || !draft)
      throw new Error("Missing control or draft");
    button.click();
    for (const animation of draft.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = time;
    }
  }, time);
}

test("existing letters slide left as the last letter rises, even on a short phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 400 });
  await page.goto("/");
  await enter(page, "WASSE");
  await waitForDraftToSettle(page);
  const [start] = await draftInk(page);
  await pauseEditAt(tile(page, "R"), 50);
  const moving = await draftInk(page);
  expect(moving[0].left).toBeLessThan(start.left - 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await waitForDraftToSettle(page);
  const settled = await draftInk(page);
  expect(settled[0].left).toBeLessThan(moving[0].left - 1);
  expect(settled[5].y).toBeLessThan(moving[5].y - 1);
});

test("rapid edits redirect the moving arc and reduced motion settles it immediately", async ({
  page,
}) => {
  await page.goto("/");
  const draft = page.locator("#draft");
  await enter(page, "W");
  await waitForDraftToSettle(page);
  await pauseEditAt(tile(page, "A"), 50);
  const [moving] = await draftInk(page);
  await pauseEditAt(tile(page, "S"), 0);
  expect((await draftInk(page))[0].left).toBeCloseTo(moving.left, 1);
  for (const letter of "SER") await tile(page, letter).press("Enter");
  await button(page, "Letzten Buchstaben löschen").press("Enter");
  await tile(page, "R").press("Enter");
  await expect(draft).toHaveText("WASSER");
  await expect(page.getByRole("status")).toHaveText("Dein Wort, W A S S E R");
  await waitForDraftToSettle(page);
  const settled = await draftInk(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "Letzten Buchstaben löschen").press("Enter");
  await tile(page, "R").press("Enter");
  expect(await draftInk(page)).toEqual(settled);
});

async function openPausedRound(page: Page) {
  await page.goto("/");
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

test("the draft stays editable without Web Animations, including after a motion preference change", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await openPausedRound(page);
  await page.evaluate(() => {
    Object.defineProperty(Element.prototype, "animate", { value: undefined });
  });
  await enter(page, "WASSER");
  await expect(page.locator("#draft")).toHaveText("WASSER");
  await expect(button(page, "Wort prüfen")).toBeEnabled();
  await page.evaluate(() => {
    Object.defineProperty(Element.prototype, "getAnimations", {
      value: undefined,
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "Letzten Buchstaben löschen").tap();
  await expect(page.locator("#draft")).toHaveText("WASSE");
  await submit(page, "R");
  await expect(page.getByText("6 / 80")).toBeVisible();
  expect(await draftInk(page)).toHaveLength(6);
  await page.clock.fastForward(1400);
  await expect(page.locator("#draft")).toBeEmpty();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await submit(page, "WASSE");
  expect(await draftInk(page)).toHaveLength(5);
  await expect(page.getByRole("status")).toHaveText(
    "WASSE. Nicht in der Wortliste.",
  );
  await page.clock.fastForward(1550);
  await expect(page.locator("#draft")).toBeEmpty();
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [320, 400],
  [320, 568],
  [390, 844],
  [844, 390],
  [1180, 820],
]) {
  test(`checking a word leaves its letters alone at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    for (const [word, feedback] of [
      ["WASSER", "+6"],
      ["WASSERSTRASSEN", "+14"],
      ["WASSE", "Nicht in der Wortliste"],
      ["WART", "Das S fehlt"],
    ]) {
      await enter(page, word);
      const typed = await draftInk(page);
      await button(page, "Wort prüfen").tap();
      await expect(
        page.getByLabel("Eingabe").getByText(feedback).last(),
      ).toBeVisible();
      const checked = await draftInk(page);
      expect(checked).toHaveLength(word.length);
      for (const [i, letter] of checked.entries()) {
        const { left, right, top, bottom } = typed[i];
        expect(letter.right - letter.left, word).toBeCloseTo(right - left, 1);
        expect(letter.bottom - letter.top, word).toBeCloseTo(bottom - top, 1);
        expect(letter.left, word).toBeCloseTo(left, 1);
        // The correction sits below the draft and lifts the word.
        if (word === "WART") continue;
        // The tightest phones lift the word slightly to fit the label.
        expect(Math.abs(letter.top - top), word).toBeLessThan(3);
      }
    }
  });
}

test("the black paw draws mint from left to right behind WASSER", async ({
  page,
}) => {
  await openPausedRound(page);
  await enter(page, "WASSER");
  await pauseEditAt(button(page, "Wort prüfen"), 100);
  const start = await paintedWord(page, 100);
  if (start.paw === null) throw new Error("Missing paw at 100 ms");
  expect(start.paw).toBeLessThan(start.middle);
  expect(Math.abs(start.mint - start.paw)).toBeLessThan(5);
  const end = await paintedWord(page, 245);
  expect(end.paw).toBeGreaterThan(end.middle);
  expect(end.mint).toBeGreaterThan(start.mint);
  const still = await paintedWord(page, 420);
  expect(still.paw).toBeNull();
  expect(still.mint).toBeGreaterThan(still.ink);
  await page.clock.fastForward(1400);
  await expect(page.locator("#draft")).toBeEmpty();
});

for (const [width, height] of [
  [320, 568],
  [1180, 820],
]) {
  test(`the points show under the word, fly to the bar and then fill it at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openPausedRound(page);
    await submit(page, "WASSER");
    const progress = page.getByRole("progressbar");
    const points = page.locator("#draft").getByText("+6");
    const centre = async (time: number) => {
      await seekDraft(page, time);
      const box = await points.boundingBox();
      if (!box) throw new Error("Missing points");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    await expect(page.getByRole("status")).toHaveText(
      "WASSER. Plus 6. 6 Punkte. 1 Wort.",
    );
    await seekDraft(page, 200);
    await expect(points).toHaveCSS("opacity", "0");

    const word = await draftInk(page);
    const resting = await centre(500);
    await expect(points).toHaveCSS("opacity", "1");
    expect(resting.y).toBeGreaterThan(
      Math.max(...word.map((mark) => mark.bottom)),
    );
    const bar = await progress.boundingBox();
    if (!bar) throw new Error("Missing progress bar");
    const landed = await centre(920);
    expect(landed.x).toBeCloseTo(bar.x + (bar.width * 6) / 80, 0);
    expect(landed.y).toBeCloseTo(bar.y, 0);
    await seekDraft(page, 930);
    await expect(points).toHaveCSS("opacity", "0");

    await page.clock.runFor(890);
    await expect(page.getByText("0 / 80")).toBeVisible();
    await expect(progress).toHaveJSProperty("value", 0);
    await page.clock.runFor(110);
    const filling = await progress.evaluate(
      (bar) => (bar as HTMLProgressElement).value,
    );
    expect(filling).toBeGreaterThan(0);
    expect(filling).toBeLessThan(6);
    await page.clock.runFor(260);
    await expect(page.getByText("6 / 80")).toBeVisible();
    await expect(progress).toHaveJSProperty("value", 6);
  });
}

test("the next letter and reduced motion both settle the score at once", async ({
  page,
}) => {
  await openPausedRound(page);
  await submit(page, "WASSER");
  await expect(page.getByText("0 / 80")).toBeVisible();
  await tile(page, "N").tap();
  await expect(page.getByText("6 / 80")).toBeVisible();
  await submit(page, "EST");
  await expect(page.getByText("6 / 80")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByText("7 / 80")).toBeVisible();
  await expect(page.locator("#draft").getByText("+1")).toHaveCSS(
    "opacity",
    "1",
  );
});

test("WASSE shakes, holds, then wipes from right to left with one quiet notice", async ({
  page,
}) => {
  await openPausedRound(page);
  await enter(page, "WASSE");
  await pauseEditAt(button(page, "Wort prüfen"), 35);
  const entry = page.getByLabel("Eingabe");
  await expect(entry).toMatchAriaSnapshot(`
    - region "Eingabe":
      - status: WASSE. Nicht in der Wortliste.
  `);
  await expect(button(page, "Roswitha anstupsen")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(button(page, "Letzten Buchstaben löschen")).toBeDisabled();
  const notice = entry.locator(".feedback");
  await expect(notice).toHaveText("Nicht in der Wortliste");
  await expect(notice).toBeInViewport({ ratio: 1 });
  const shake = await paintedWord(page, 35);
  const held = await paintedWord(page, 360);
  expect(shake.ink).toBeLessThan(held.ink);
  expect(await paintedWord(page, 950)).toEqual(held);
  const right = await paintedWord(page, 1130);
  expect(right.paw).toBeGreaterThan(right.middle);
  expect(right.ink).toBeLessThan(held.ink);
  const left = await paintedWord(page, 1310);
  expect(left.paw).toBeLessThan(left.middle);
  expect(left.ink).toBeLessThan(right.ink);
  expect((await paintedWord(page, 1420)).ink).toBe(-1);
  await page.clock.fastForward(1550);
  await expect(entry).toHaveText("");
});

test("rapid submissions and new letters take over before and during the wipe", async ({
  page,
}) => {
  await openPausedRound(page);
  const check = button(page, "Wort prüfen");
  const status = page.getByRole("status");
  await submit(page, "WASSE");
  await submit(page, "WASSER");
  await expect(status).toHaveText("WASSER. Plus 6. 6 Punkte. 1 Wort.");
  await enter(page, "WASSE");
  await pauseEditAt(check, 1225);
  await page.clock.fastForward(1225);
  await expect(status).toHaveText("WASSE. Nicht in der Wortliste.");
  await expect(tile(page, "W")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.clock.fastForward(1600);
  await expect(status).toHaveText("Dein Wort, W");
  await expect(page.locator("#draft")).toHaveText("W");
  await expect(check).toBeDisabled();
  await submit(page, "EST");
  await page.clock.fastForward(1400);
  await expect(page.getByText("7 / 80")).toBeVisible();
  await button(page, "2 Wörter").tap();
  await expect(page.getByRole("listitem")).toHaveText(["WASSER+6", "WEST+1"]);
});

test("reduced motion restores the complete spelling mid-wipe without replay", async ({
  page,
}) => {
  await openPausedRound(page);
  await enter(page, "WASSE");
  await pauseEditAt(button(page, "Wort prüfen"), 1250);
  const wiped = await paintedWord(page, 1250);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await waitForDraftToSettle(page);
  const still = await paintedWord(page, 1250);
  expect(still.paw).toBeNull();
  expect(still.ink).toBeGreaterThan(wiped.ink);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.fastForward(1549);
  expect(await paintedWord(page, 1549)).toEqual(still);
  await page.clock.fastForward(1);
  await expect(page.locator("#draft")).toBeEmpty();
});
