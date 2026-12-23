import { expect, type Page, test } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const tile = (page: Page, letter: string) =>
  button(page, letter === "S" ? "S, Pflichtbuchstabe" : letter);

async function enter(page: Page, word: string) {
  for (const letter of word) await tile(page, letter).tap();
}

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

test("correct a draft, cancel by sliding off and hold for half a second to clear", async ({
  page,
}) => {
  const remove = button(page, "Letzten Buchstaben löschen");
  await enter(page, "STERR");
  await remove.tap();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();

  await page.clock.install();
  await remove.hover();
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.clock.fastForward(501);
  await remove.hover();
  await page.mouse.up();
  await expect(page.getByText("STER", { exact: true })).toBeVisible();

  await page.mouse.down();
  await page.clock.fastForward(501);
  await expect(remove).toBeDisabled();
  await page.mouse.up();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
});

test("shuffle changes the outer letters, keeping the red center and draft", async ({
  page,
}) => {
  await enter(page, "ST");
  const positions = () =>
    Promise.all(
      Array.from("WAENRT", (letter) => tile(page, letter).boundingBox()),
    );
  const before = await positions();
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
  await button(page, "Buchstaben mischen").tap();
  expect(await positions()).not.toEqual(before);
  expect(await tile(page, "S").boundingBox()).toEqual(center);
  await enter(page, "RESS");
  await expect(page.getByText("STRESS", { exact: true })).toBeVisible();
});

async function submit(page: Page, word: string) {
  await enter(page, word);
  await button(page, "Wort prüfen").tap();
}

test("correct the same draft until it includes the required center", async ({
  page,
}) => {
  const message = page.getByRole("status");
  await submit(page, "W");
  await expect(message).toHaveText("Mindestens vier Buchstaben");
  await expect(page.getByText("W", { exact: true })).toBeVisible();
  await submit(page, "ARTEN");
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
  await expect(page.getByText("S", { exact: true })).toBeVisible();
});

test("unknown and repeated words clear the draft and keep the first score", async ({
  page,
}) => {
  const message = page.getByRole("status");
  await submit(page, "STRESS");
  await expect(
    page.getByLabel("Eingabe").getByText("+6", { exact: true }),
  ).toBeVisible();
  await submit(page, "STRESS");
  await expect(message).toHaveText("Schon gefunden!");
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await enter(page, "S");
  await expect(page.getByText("Schon gefunden!")).toBeHidden();
  await page.clock.install();
  await submit(page, "SSS");
  await expect(message).toHaveText("Nicht in der Wortliste");
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await page.clock.fastForward(1200);
  await expect(message).toBeEmpty();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "6");
  await expect(page.getByText("1 Wort", { exact: true })).toBeVisible();
});

const firstTwelve = [
  "WASSER",
  "STERNWARTE",
  "STRASSEN",
  "RASEN",
  "TASSEN",
  "WESEN",
  "WESTEN",
  "STERNE",
  "TASTEN",
  "NESTER",
  "TESTEN",
  "ERNST",
];

for (const [last, points, total] of [
  ["STERN", 5, 80],
  ["WARTENS", 10, 85],
] as const) {
  test(`finish at ${total} and show the final answer in discovery order`, async ({
    page,
  }) => {
    for (const word of firstTwelve) await submit(page, word);
    await expect(page.getByText("75 / 80", { exact: true })).toBeVisible();
    await submit(page, last);
    await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
    await expect(
      page.getByText(`${total} / 80`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("13 Wörter", { exact: true })).toBeVisible();
    const finds = page.getByRole("listitem");
    await expect(finds).toHaveCount(13);
    await expect(finds.first()).toContainText("WASSER");
    await expect(finds.last()).toContainText(last);
    await expect(finds.last()).toContainText(`+${points}`);
    await expect(finds.last()).toBeInViewport({ ratio: 1 });
    await expect(tile(page, "S")).toBeHidden();
    await expect(button(page, "Wort prüfen")).toBeHidden();
  });
}

test("read the rules and return to the draft with larger text", async ({
  page,
}) => {
  await page.addStyleTag({ content: ":root { font-size: 200% }" });
  await enter(page, "ST");
  const help = button(page, "Spielhilfe");
  await help.tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("80 Punkte");
  await expect(dialog).toContainText("Isogramm");
  await expect(dialog).toContainText("ß");
  await expect(button(page, "Schließen")).toBeInViewport();
  await button(page, "Schließen").tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("ST", { exact: true })).toBeVisible();
});

for (const [width, height, size] of [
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
    await submit(page, "S");
    const message = page.getByRole("status");
    await expect(message).toHaveText("Mindestens vier Buchstaben");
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
    await button(page, "Letzten Buchstaben löschen").tap();
    await enter(page, "WASSERSTRASSEN");
    const word = page.getByText("WASSERSTRASSEN", { exact: true });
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
    const draftSize = await word.evaluate(
      (node) => getComputedStyle(node).fontSize,
    );
    await button(page, "Wort prüfen").tap();
    await expect(
      page.getByLabel("Eingabe").getByText("+14", { exact: true }),
    ).toHaveCSS("font-size", draftSize);
  });
}
