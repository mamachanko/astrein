import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, helpButton, submit } from "./play-round.ts";

test.use({
  browserName: "webkit",
  isMobile: true,
  viewport: { width: 1180, height: 700 },
});

test("share a daily result after the finish animation on a landscape iPad", async ({
  page,
}) => {
  const { instant, solutions, center } = dailyExamples[0];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/?daily");
  for (const word of solutions) await submit(page, word, center);

  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "81 Punkte",
  );
  const open = button(page, "Ergebnis teilen");
  await expect(open).toBeVisible();
  await expect(open).toBeInViewport({ ratio: 1 });
  const picture = await page.evaluateHandle(() => {
    const sent = Promise.withResolvers<string | undefined>();
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: {
        value: async (data: ShareData) => sent.resolve(data.files?.[0].name),
      },
    });
    return sent;
  });
  await open.tap();
  expect(await picture.evaluate(({ promise }) => promise)).toBe(
    "Astrein-2026-03-29.png",
  );
});

test("dialogs opened by touch show no focus ring, while keyboard users keep theirs", async ({
  page,
}) => {
  const { instant, solutions, center } = dailyExamples[0];
  await page.clock.setFixedTime(new Date(instant));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?daily");
  for (const word of solutions) await submit(page, word, center);
  const ringed = () =>
    page.evaluate(() => {
      const { outlineStyle } = getComputedStyle(
        document.activeElement ?? document.body,
      );
      return outlineStyle !== "none";
    });
  await helpButton(page).tap();
  await expect(page.getByRole("dialog", { name: "So geht’s" })).toBeFocused();
  expect(await ringed()).toBe(false);
  await button(page, "Deine Ergebnisse").tap();
  await expect(
    page.getByRole("dialog", { name: "Deine Ergebnisse" }),
  ).toBeFocused();
  expect(await ringed()).toBe(false);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await helpButton(page).press("Enter");
  await expect(button(page, "Schließen")).toBeFocused();
  expect(await ringed()).toBe(true);
});

test("enlarged points stay above the board on a short phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 400 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  await submit(page, "WASSERSTRASSEN");
  const board = await page
    .getByRole("group", { name: "Buchstaben" })
    .boundingBox();
  const points = await page
    .getByLabel("Eingabe")
    .getByText("+14")
    .boundingBox();
  if (!board || !points) throw new Error("Missing board or points");
  expect(points.y + points.height).toBeLessThan(board.y);
});
