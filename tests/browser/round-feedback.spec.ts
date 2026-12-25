import { expect, type Locator, test } from "@playwright/test";
import { button, enter, submit } from "./play-round.ts";

const fontSize = (target: Locator) =>
  target.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));

for (const [width, height] of [
  [320, 400],
  [320, 568],
  [568, 320],
  [540, 520],
]) {
  test(`the complete short-word correction grows within two lines at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const board = page.getByRole("group", { name: "Buchstaben" });
    const start = await board.boundingBox();
    await submit(page, "S");
    const message = page.getByLabel("Eingabe").getByRole("status");
    await expect(message).toMatchAriaSnapshot(
      "- status: Mindestens vier Buchstaben",
    );
    const score = page.getByText("0 / 80");
    const word = page.getByText("S", { exact: true });
    const normal = await fontSize(message);
    const normalScore = await fontSize(score);
    const normalDraft = await fontSize(word);
    await page.addStyleTag({ content: ":root {font-size: 200%}" });
    expect(await fontSize(score)).toBeGreaterThan(normalScore);
    expect(await fontSize(word)).toBeGreaterThan(normalDraft);
    const enlarged = await fontSize(message);
    expect(enlarged).toBeGreaterThan(normal);
    const bar = await page.getByRole("progressbar").boundingBox();
    const draft = await word.boundingBox();
    const note = await message.boundingBox();
    if (!bar || !draft || !note || !start) throw new Error("Missing feedback");
    if (width < height)
      expect(draft.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(note.y).toBeGreaterThanOrEqual(draft.y + draft.height);
    expect(
      note.y + note.height <= start.y || note.x + note.width <= start.x,
    ).toBe(true);
    expect(note.height).toBeGreaterThan(enlarged * 1.5);
    expect(note.height).toBeLessThan(enlarged * 2.5);
    expect(await board.boundingBox()).toEqual(start);
  });
}

test("the checkmark looks pressed and submits only with a draft", async ({
  page,
}) => {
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

  const disabled = await pressCheck();
  expect(disabled.pressed).toEqual(disabled.before);
  await expect(message).toBeEmpty();

  await enter(page, "S");
  const enabled = await pressCheck();
  expect(enabled.pressed).not.toEqual(enabled.before);
  await expect(message).toHaveText("Mindestens vier Buchstaben");
});
