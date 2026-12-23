import { expect, test } from "@playwright/test";
import { button, enter, submit } from "./play-round.ts";

for (const [width, height] of [
  [320, 568],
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
    const size = () =>
      message.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const normal = await size();
    await page.addStyleTag({ content: ":root {font-size: 200%}" });
    const enlarged = await size();
    expect(enlarged).toBeGreaterThan(normal);
    const bar = await page.getByRole("progressbar").boundingBox();
    const draft = await page.getByText("S", { exact: true }).boundingBox();
    const note = await message.boundingBox();
    if (!bar || !draft || !note || !start) throw new Error("Missing feedback");
    if (width < height)
      expect(draft.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(note.y).toBeGreaterThanOrEqual(draft.y + draft.height);
    expect(note.y + note.height).toBeLessThanOrEqual(start.y);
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
