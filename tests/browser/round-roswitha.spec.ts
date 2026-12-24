import { expect, type Page, test } from "@playwright/test";
import { button, enter, helpButton, submit } from "./play-round.ts";

async function pauseClock(page: Page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("Roswitha faces a playable title, centered together above the score", async ({
  page,
}) => {
  const title = helpButton(page);
  const pet = button(page, "Roswitha anstupsen");
  await expect(pet).toBeInViewport({ ratio: 1 });
  const logo = await title.boundingBox();
  const dog = await pet.boundingBox();
  const bar = await page.getByRole("progressbar").boundingBox();
  if (!logo || !dog || !bar) throw new Error("Missing title, dog or score");
  expect(logo.x + logo.width).toBeLessThan(dog.x);
  expect((logo.x + dog.x + dog.width) / 2).toBeCloseTo(bar.x + bar.width / 2);
  expect(dog.y + dog.height).toBeLessThan(bar.y);
  await title.tap();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test.describe("title with a pointer", () => {
  test.use({ hasTouch: false });

  test("the title reveals help on hover and keyboard focus without moving the score", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 400 });
    const title = page.getByRole("heading", { level: 1 }).getByRole("button");
    await expect(title).toHaveAccessibleName(
      "Astrein – Spielhilfe und Ergebnisse",
    );
    const cue = title.getByText("Spielhilfe", { exact: true });
    const score = page.getByText("0 / 80", { exact: true });
    const before = await score.boundingBox();
    await expect(cue).toBeHidden();
    await title.hover();
    await expect(cue).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(cue).toBeHidden();
    await page.keyboard.press("Tab");
    await expect(title).toBeFocused();
    await expect(cue).toBeVisible();
    expect(await score.boundingBox()).toEqual(before);
    const hint = await cue.boundingBox();
    if (!hint || !before) throw new Error("Missing cue or score");
    expect(hint.y + hint.height).toBeLessThanOrEqual(before.y);

    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "So geht’s" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(title).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cue).toBeHidden();
  });
});

test("a reply replaces just the title for 2.1 seconds and can be dismissed", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pauseClock(page);
  const title = helpButton(page);
  const pet = button(page, "Roswitha anstupsen");
  const reply = page.getByRole("button", { name: /Na, du\?.*Schließen/ });
  await pet.tap();
  await expect(title).toBeHidden();
  await expect(reply).toBeVisible();
  await page.clock.runFor(2099);
  await expect(reply).toBeVisible();
  await page.clock.runFor(1);
  await expect(reply).toBeHidden();
  await expect(title).toBeVisible();

  await page.clock.runFor(1000);
  await pet.tap();
  await reply.tap();
  await expect(title).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("every tap renews the streak until three quiet seconds or a new round", async ({
  page,
}) => {
  await pauseClock(page);
  const pet = button(page, "Roswitha anstupsen");
  const opening = page.getByText("Na, du?", { exact: true });
  await pet.tap();
  await expect(opening).toBeVisible();
  await page.clock.runFor(2500);
  await pet.tap();
  await expect(page.getByText("Ja, ich hör dich.")).toBeVisible();
  await page.clock.runFor(2999);
  await pet.tap();
  await expect(page.getByText("Hinterm Ohr, bitte.")).toBeVisible();
  await page.clock.runFor(3000);
  await pet.tap();
  await expect(opening).toBeVisible();
  await pet.tap();
  await expect(page.getByText("Ja, ich hör dich.")).toBeVisible();

  await page.reload();
  await pet.tap();
  await expect(opening).toBeVisible();
});

test("the draft shows the points while Roswitha celebrates only the isogram", async ({
  page,
}) => {
  const title = helpButton(page);
  const entry = page.getByLabel("Eingabe");
  await submit(page, "STRESS");
  await expect(title).toBeVisible();
  await expect(entry.getByText("+6", { exact: true })).toBeVisible();
  await submit(page, "WARTENS");
  const cheer = page.getByRole("button", { name: /Alle sieben! Wuff!/ });
  await expect(cheer).toHaveText("Alle sieben! Wuff!");
  await expect(entry.getByText("+10", { exact: true })).toBeVisible();
  await expect(entry.getByRole("status")).toContainText("Isogramm. Plus 10.");
  await enter(page, "W");
  await expect(cheer).toBeHidden();
  await expect(entry.getByText("W", { exact: true })).toBeVisible();
  await expect(title).toBeVisible();
});

test("dismissing Roswitha leaves each correction or notice intact", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pauseClock(page);
  const message = page.getByLabel("Eingabe").getByRole("status");
  for (const [letters, quip, feedback] of [
    ["W", "Vier Buchstaben, bitte!", "Mindestens vier Buchstaben"],
    ["ARTEN", "Psst! Da fehlt das S.", "Das S fehlt"],
    ["SS", "Das kenn ich ja gar nicht!", "Nicht in der Wortliste"],
  ]) {
    await submit(page, letters);
    await button(page, `${quip} · Schließen`).tap();
    await expect(message).toHaveText(feedback);
  }
  await submit(page, "NEST");
  await submit(page, "NEST");
  await button(page, "Schon erschnüffelt! · Schließen").tap();
  await expect(message).toHaveText("Schon gefunden!");
  await expect(page.getByText("1 / 80")).toBeVisible();
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [844, 390],
  [820, 1180],
  [1180, 820],
]) {
  test(`rapid taps preserve play and leave space for large text at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await pauseClock(page);
    await submit(page, "NEST");
    await enter(page, "ST");
    const pet = button(page, "Roswitha anstupsen");
    const title = helpButton(page);
    const reply = page.getByRole("button", { name: /· Schließen/ });
    await pet.tap();
    const normal = await reply.evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    await reply.tap();
    await page.addStyleTag({ content: ":root {font-size: 200%}" });
    const still = [
      pet,
      page.getByRole("group", { name: "Buchstaben" }),
      button(page, "Letzten Buchstaben löschen"),
      button(page, "Buchstaben mischen"),
      button(page, "Wort prüfen"),
    ];
    const positions = () =>
      Promise.all(still.map((control) => control.boundingBox()));
    const before = await positions();
    const logo = await title.boundingBox();
    for (let i = 0; i < 6; i++) await pet.tap();
    await expect(reply).toHaveText("Sieben Tasten und du triffst den Hund.");
    await expect(reply).toBeInViewport({ ratio: 1 });
    const speech = await reply.boundingBox();
    const score = await button(page, "1 Wort").boundingBox();
    if (!logo || !speech || !score) throw new Error("Missing speech or score");
    expect(speech.x).toBe(logo.x);
    expect(speech.width).toBe(logo.width);
    expect(speech.y + speech.height).toBeLessThan(score.y);
    const large = await reply.evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    expect(large).toBeGreaterThan(normal);
    expect(await positions()).toEqual(before);
    await expect(page.getByText("1 / 80")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await enter(page, "R");
    await expect(page.getByText("STR", { exact: true })).toBeVisible();
    await expect(title).toBeVisible();
  });
}

test("the portrait phone leaves balanced space for corrections and controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const board = page.getByRole("group", { name: "Buchstaben" });
  const area = await board.boundingBox();
  if (!area) throw new Error("Missing board");
  // Titel R centers the board near 480px on the 844px screen.
  expect(Math.abs(area.y + area.height / 2 - 480)).toBeLessThan(5);
  await submit(page, "S");
  expect(await board.boundingBox()).toEqual(area);
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const note = await page
    .getByLabel("Eingabe")
    .getByRole("status")
    .boundingBox();
  const enlarged = await board.boundingBox();
  if (!note || !enlarged) throw new Error("Missing correction or board");
  expect(note.y + note.height).toBeLessThan(enlarged.y);
  expect(enlarged).toEqual(area);
});
