import { expect, type Locator, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import {
  button,
  cobalt,
  coral,
  draftInk,
  enter,
  helpButton,
  rowInk,
  submit,
  tile,
} from "./play-round.ts";

test.use({ reducedMotion: "reduce" });

for (const puzzle of dailyExamples.slice(0, 2)) {
  test(`the ${puzzle.points}-point finish keeps both columns aligned on small and enlarged screens`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(puzzle.instant));
    await page.setViewportSize({ width: 320, height: 400 });
    await page.goto("/?daily");
    for (const word of puzzle.solutions) {
      for (const letter of word)
        await tile(page, letter, puzzle.center).press("Enter");
      await button(page, "Wort prüfen").press("Enter");
    }
    const heading = page.getByRole("heading", {
      name: puzzle.points === 80 ? "Perfekt gespielt!" : "Astrein!",
    });
    await expect(heading).toBeFocused();
    await expect(page.getByRole("progressbar")).toBeHidden();
    const played = page.getByRole("region", { name: "Du" });
    const best = page.getByRole("region", { name: "Optimum" });
    await expect(played).toContainText(`${puzzle.points} Punkte`);
    await expect(best).toContainText(/12\s*Wörter\s*80 Punkte/);
    for (const [width, height, size] of [
      [320, 400, 100],
      [320, 480, 200],
      [1180, 700, 200],
    ]) {
      await page.setViewportSize({ width, height });
      await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
      const left = await played.boundingBox();
      const right = await best.boundingBox();
      if (!left || !right) throw new Error("Missing comparison");
      expect(left.width).toBeCloseTo(right.width, 0);
      expect(right.x).toBeCloseTo(left.x + left.width, 0);
      expect(right.y).toBe(left.y);
      expect(right.height).toBe(left.height);
      const label = best.getByRole("heading");
      expect(
        await label.evaluate((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getClientRects().length;
        }),
      ).toBe(1);
      await button(page, "Wörter vergleichen").tap();
      const last = page
        .getByRole("list", { name: "Deine Wörter" })
        .getByRole("listitem")
        .last();
      await expect(last).toHaveText(`WESTEN+6${puzzle.points}`);
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      expect((await rowInk(last)).accentedLetters).toBe(
        puzzle.center === "E" ? "EE" : "S",
      );
      await expect(page.getByRole("list")).toHaveCount(2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      // The card clips what does not fit, so the page alone cannot tell.
      const card = page.locator(".comparison");
      expect(await card.evaluate((node) => node.scrollWidth)).toBe(
        await card.evaluate((node) => node.clientWidth),
      );
      const share = button(page, "Ergebnis teilen");
      await share.scrollIntoViewIfNeeded();
      await expect(share).toBeInViewport({ ratio: 1 });
      await button(page, "Wörter vergleichen").tap();
    }
  });
}

for (const [width, height, size] of [
  [320, 500, 100],
  [320, 568, 100],
  [390, 844, 200],
  [820, 1180, 100],
  [1024, 768, 200],
  [1133, 520, 100],
  [1180, 820, 100],
  [1180, 820, 200],
  [1366, 1024, 100],
]) {
  test(`the bar crosses the screen between the score and the word at ${width} × ${height} with ${size}% text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    const measure = async (locator: Locator) => {
      const box = await locator.boundingBox();
      if (!box) throw new Error(`Missing ${locator}`);
      return { ...box, bottom: box.y + box.height };
    };
    const bar = await measure(page.getByRole("progressbar"));
    expect([bar.x, bar.width]).toEqual([0, width]);
    expect(bar.height).toBeCloseTo(Math.min(16, height * 0.03), 1);
    await page.keyboard.press("Tab");
    const count = page.getByText("0 Wörter");
    for (const above of [
      page.getByRole("img", { name: "Astrein" }),
      page.getByRole("img", { name: "Roswitha" }),
      helpButton(page).getByText("Spielhilfe"),
      page.getByText("0 / 80"),
      count,
    ])
      expect((await measure(above)).bottom).toBeLessThanOrEqual(bar.y);
    // The word count's focus ring is 3 px thick.
    expect(
      Math.round(bar.y - (await measure(count)).bottom),
    ).toBeGreaterThanOrEqual(3);
    await enter(page, "WASSERSTRASSEN");
    const word = (await draftInk(page)).map((mark) => mark.top);
    expect(Math.min(...word)).toBeGreaterThan(bar.bottom);
    const tiles = await measure(
      page.getByRole("group", { name: "Buchstaben" }),
    );
    expect(tiles.y).toBeGreaterThan(bar.bottom);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

for (const [width, height] of [
  [420, 712],
  [320, 400],
  [320, 568],
  [390, 844],
]) {
  test(`center the first letter, word and points at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(tile(page, "W")).toBeVisible();
    await expect(page.locator("#draft")).toBeEmpty();
    const bar = await page.getByRole("progressbar").boundingBox();
    const top = await page
      .locator("#board .hex")
      .evaluateAll((tiles) =>
        Math.min(...tiles.map((tile) => tile.getBoundingClientRect().top)),
      );
    if (!bar) throw new Error("Missing progress bar");
    const middle = (bar.y + bar.height + top) / 2;
    for (const [letters, text] of [
      ["W", "W"],
      ["ASSER", "WASSER"],
      ["", "+6"],
    ]) {
      if (letters) await enter(page, letters);
      else await button(page, "Wort prüfen").tap();
      const ink = await draftInk(page);
      if (letters) {
        expect(ink.map((mark) => mark.color)).toEqual(
          text === "W"
            ? [cobalt]
            : [cobalt, cobalt, coral, coral, cobalt, cobalt],
        );
        const left = Math.min(...ink.map((mark) => mark.left));
        const right = Math.max(...ink.map((mark) => mark.right));
        const high = Math.min(...ink.map((mark) => mark.top));
        const low = Math.max(...ink.map((mark) => mark.bottom));
        expect(Math.abs((left + right) / 2 - width / 2)).toBeLessThan(3);
        expect(Math.abs((high + low) / 2 - middle)).toBeLessThan(3);
        if (text === "WASSER") {
          expect(ink[2].y).toBeLessThan(Math.min(ink[0].y, ink[5].y) - 3);
          await expect(page.getByLabel("Eingabe")).toMatchAriaSnapshot(`
            - region "Eingabe":
              - text: WASSER
              - status: Dein Wort, W A S S E R
          `);
        }
      } else {
        expect(ink.map((mark) => mark.color)).toEqual([
          cobalt,
          cobalt,
          coral,
          coral,
          cobalt,
          cobalt,
        ]);
        const points = page
          .getByLabel("Eingabe")
          .getByText("+6", { exact: true });
        const box = await points.boundingBox();
        if (!box) throw new Error("Missing points");
        expect(box.y).toBeGreaterThan(
          Math.max(...ink.map((mark) => mark.bottom)),
        );
        expect(box.y + box.height).toBeLessThanOrEqual(top);
        await expect(page.getByLabel("Eingabe")).toMatchAriaSnapshot(`
          - region "Eingabe":
            - status: WASSER. Plus 6. 6 Punkte. 1 Wort.
        `);
      }
      const draft = page.locator("#draft");
      await expect(draft).toHaveText(text);
      const entry = await draft.boundingBox();
      if (!entry) throw new Error(`Missing ${text}`);
      expect(Math.abs(entry.y + entry.height / 2 - middle), text).toBeLessThan(
        3,
      );
    }
  });
}

test("keep the play row through review and the check button's size for sharing", async ({
  page,
}) => {
  const puzzle = dailyExamples[1];
  await page.clock.setFixedTime(new Date(puzzle.instant));
  await page.goto("/?daily");
  const controls = [
    "Letzten Buchstaben löschen",
    "Buchstaben mischen",
    "Wort prüfen",
  ];
  const boxes = await Promise.all(
    controls.map((name) => button(page, name).boundingBox()),
  );
  const check = boxes[2];
  if (!check) throw new Error("Missing check button");
  const middle = check.y + check.height / 2;
  async function expectAligned(name: string) {
    const box = await button(page, name).boundingBox();
    if (!box) throw new Error(`Missing ${name}`);
    expect
      .soft(Math.abs(box.y + box.height / 2 - middle), name)
      .toBeLessThan(1);
  }
  await submit(page, puzzle.solutions[0]);
  await button(page, "1 Wort").tap();
  await expectAligned("Zurück zum Spiel");
  await button(page, "Zurück zum Spiel").tap();
  for (const word of puzzle.solutions.slice(1)) {
    for (const letter of word) await tile(page, letter).press("Enter");
    await button(page, "Wort prüfen").press("Enter");
  }
  await expect(button(page, "Wörter vergleichen")).toBeVisible();
  const share = await button(page, "Ergebnis teilen").boundingBox();
  expect(share?.width).toBeCloseTo(check.width);
  expect(share?.height).toBeCloseTo(check.height);
});

test("the 17-letter draft uses the short phone's width without shifting the board", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 400 });
  await page.goto("/");
  const board = page.getByRole("group", { name: "Buchstaben" });
  const before = await board.boundingBox();
  await enter(page, "SEEWASSERSTRASSEN");
  const ink = await draftInk(page);
  expect(ink[0].left).toBeGreaterThan(0);
  expect(ink[16].right).toBeLessThan(320);
  expect(ink[16].right - ink[0].left).toBeGreaterThan(260);
  expect(ink[8].y).toBeLessThan(Math.min(ink[0].y, ink[16].y) - 13);
  await button(page, "Buchstaben mischen").tap();
  expect(await draftInk(page)).toEqual(ink);
  expect(await board.boundingBox()).toEqual(before);
});

test("a phone in landscape shows the scores, the strip and sharing together", async ({
  page,
}) => {
  const puzzle = dailyExamples[1];
  await page.clock.setFixedTime(new Date(puzzle.instant));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/?daily");
  for (const word of puzzle.solutions) await submit(page, word);
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeInViewport({ ratio: 1 });
  for (const name of ["Du", "Optimum"])
    await expect(page.getByRole("region", { name })).toBeInViewport({
      ratio: 1,
    });
  await expect(
    page.getByText("Wörter vergleichen", { exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const share = button(page, "Ergebnis teilen");
  await expect(share).toBeInViewport({ ratio: 1 });
  const box = await share.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});
