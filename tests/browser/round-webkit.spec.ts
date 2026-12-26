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

  await expect(page.getByText("81 / 80")).toBeVisible();
  const open = button(page, "Ergebnis teilen");
  await expect(open).toBeVisible();
  await open.tap();
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  await expect(dialog.getByRole("region")).toContainText("81P · 13W · 1I");
  await expect(button(page, "Teilen")).toBeInViewport({ ratio: 1 });
});
