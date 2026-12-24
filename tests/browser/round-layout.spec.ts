import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, tile } from "./play-round.ts";

test.use({ reducedMotion: "reduce" });

for (const puzzle of dailyExamples.slice(0, 2)) {
  test(`the ${puzzle.points}-point finish clears the progress bar on short phones`, async ({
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
    const heading = page.getByRole("heading", { name: "ASTREIN!" });
    await expect(heading).toBeFocused();
    for (const height of [400, 480]) {
      if (height === 480) {
        await page.setViewportSize({ width: 320, height });
        await page.reload();
      }
      const bar = await page.getByRole("progressbar").boundingBox();
      const title = await heading.boundingBox();
      const share = await button(page, "Ergebnis teilen").boundingBox();
      const last = page.getByRole("listitem").last();
      await expect(last).toHaveText("WESTEN+6");
      await expect(last).toBeInViewport({ ratio: 1 });
      const first = await page.getByRole("listitem").first().boundingBox();
      if (!bar || !title || !share || !first) throw new Error("Missing finish");
      expect(title.y).toBeGreaterThan(bar.y + bar.height);
      expect(share.y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(first.y).toBeGreaterThanOrEqual(share.y + share.height);
      await expect(page.getByText(`${puzzle.points} / 80`)).toBeInViewport({
        ratio: 1,
      });
    }
  });
}
