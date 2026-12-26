import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, helpButton, submit, tile } from "./play-round.ts";

test.use({ timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });

for (const {
  instant,
  date,
  letters,
  center,
  solutions,
  points,
} of dailyExamples) {
  test(`play the Berlin puzzle for ${date} on a fresh device`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto("/?daily&date=2064-02-29");
    const board = page.getByRole("group", { name: "Buchstaben" });
    await expect(board.getByRole("button")).toHaveCount(7);
    for (const letter of letters)
      await expect(tile(page, letter, center)).toBeVisible();

    const help = page.getByRole("dialog");
    await helpButton(page).tap();
    await expect(help).toContainText(date.split("-").reverse().join("."));
    await expect(help).toContainText(`Das rote ${center} muss dabei sein`);
    await expect(help).not.toContainText(solutions[0]);
    await button(page, "Schließen").tap();

    for (const word of solutions.toReversed()) await submit(page, word, center);
    await expect(
      page.getByRole("heading", {
        name: points === 80 ? "Perfekt gespielt!" : "Astrein!",
      }),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Du" })).toContainText(
      `${points} Punkte`,
    );
    await helpButton(page).tap();
    await expect(help).toContainText(`${points} Punkte möglich`);
    await expect(help).toContainText(solutions.join(", "));
  });
}
