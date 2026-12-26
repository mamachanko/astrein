import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import {
  button,
  cobalt,
  coral,
  draftInk,
  enter,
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
    await expect(best).toContainText(/12\s*Wörter\s*80 Punkte\s*1 Isogramm/);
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
      await button(page, "Deine Wörter anzeigen").tap();
      const last = page.getByRole("listitem").last();
      await expect(last).toHaveText("WESTEN+6");
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      expect((await rowInk(last)).accentedLetters).toBe(
        puzzle.center === "E" ? "EE" : "S",
      );
      await button(page, "Optimale Lösung anzeigen").tap();
      await expect(page.getByRole("list")).toHaveCount(2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      const share = button(page, "Ergebnis teilen");
      await share.scrollIntoViewIfNeeded();
      await expect(share).toBeInViewport({ ratio: 1 });
      await button(page, "Optimale Lösung ausblenden").tap();
      await button(page, "Deine Wörter ausblenden").tap();
    }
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

test("keep the play row through review, completion and sharing", async ({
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
  await expect(button(page, "Deine Wörter anzeigen")).toBeVisible();
  await button(page, "Ergebnis teilen").tap();
  for (const [i, name] of ["Zurück", "Teilen"].entries()) {
    const action = button(page, name);
    await expect(action).toBeInViewport({ ratio: 1 });
    expect.soft(await action.boundingBox(), name).toEqual(boxes[i * 2]);
  }
  await button(page, "Zurück").tap();
  await expect(
    page.getByRole("dialog", { name: "Dein Ergebnis" }),
  ).toBeHidden();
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
