import { expect, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, submit } from "./play-round.ts";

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
  await open.tap();
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const image = dialog.getByRole("img", {
    name: /81 Punkte, 13 Wörter, 1 Isogramm/,
  });
  await expect(image).toBeVisible();
  const send = button(page, "Teilen");
  await expect(send).toBeEnabled();
  await expect(send).toBeInViewport({ ratio: 1 });
});
