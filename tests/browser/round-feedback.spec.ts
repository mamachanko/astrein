import { expect, type Locator, type Page, test } from "@playwright/test";
import { button, cobalt, draftInk, enter, submit, tile } from "./play-round.ts";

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
    await expect(message).toHaveText("Nicht in der Wortliste");
    const notice = await message.boundingBox();
    if (!notice) throw new Error("Missing notice");
    expect(notice.height).toBeLessThan(enlarged * 2.5);
    await expect(message).toBeInViewport({ ratio: 1 });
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
  expect(await draftInk(page)).toEqual([]);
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

test("the draft stays editable without Web Animations, including after a motion preference change", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/");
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
  expect(errors).toEqual([]);
});
