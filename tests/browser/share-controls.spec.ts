import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { testData } from "../../web/round/test-data.ts";
import { sampleSpielzettel as sample } from "../spielzettel.ts";
import {
  button,
  enter,
  openHistory,
  submit,
  switchApp,
  tile,
} from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  await page.route("**/game.json", (route) =>
    route.fulfill({
      json: {
        corpus: [...testData.corpus].sort(),
        pool: testData.pool,
        sources: {},
        notices: "Example",
      },
    }),
  );
});

async function openPreview(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-04-10T12:00:00Z"));
  await page.goto("/");
  for (const word of sample.answers) await submit(page, word);
  await button(page, "Ergebnis teilen").tap();
  return page.getByRole("dialog", { name: "Dein Ergebnis" });
}

test("unavailable or failed file sharing offers the same picture for saving and allows a retry", async ({
  page,
}) => {
  const dialog = await openPreview(page);
  const image = dialog.getByRole("img", { name: /80 Punkte/ });
  await expect(image).toBeVisible();
  const src = await image.getAttribute("src");
  const png = await image.evaluate(async (img: HTMLImageElement) =>
    Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())),
  );
  const status = dialog.getByRole("status");
  const send = button(page, "Teilen");
  for (const outcome of ["unavailable", "unsupported", "failed", "success"]) {
    const calls = await page.evaluateHandle((outcome) => {
      const calls: ShareData[] = [];
      Object.defineProperties(navigator, {
        share: {
          configurable: true,
          value:
            outcome === "unavailable"
              ? undefined
              : async (data: ShareData) => {
                  calls.push(data);
                  if (outcome === "failed")
                    throw new DOMException("Denied", "NotAllowedError");
                },
        },
        canShare: {
          configurable: true,
          value: () => outcome !== "unsupported",
        },
      });
      return calls;
    }, outcome);
    if (outcome !== "success") {
      const download = page.waitForEvent("download");
      await send.press("Enter");
      const saved = await download;
      expect(saved.suggestedFilename()).toBe("Astrein-2026-04-10.png");
      expect(await readFile(await saved.path())).toEqual(Buffer.from(png));
    } else await send.tap();
    if (outcome === "failed") {
      await page.setViewportSize({ width: 320, height: 400 });
      await page.addStyleTag({ content: ":root {font-size: 200%}" });
      await expect(status).toBeInViewport({ ratio: 1 });
      await expect(send).toBeInViewport({ ratio: 1 });
    }
    await expect(status).toHaveText(outcome === "success" ? "" : /speichern/);
    await expect(image).toHaveAttribute("src", src ?? "");
    await expect(image).toHaveCSS("pointer-events", "auto");
    expect(await calls.evaluate((calls) => calls.length)).toBe(
      outcome === "failed" || outcome === "success" ? 1 : 0,
    );
  }
});

test("the two controls and passive preview stay usable with large text after midnight", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-04-10T21:58:00Z") });
  await page.goto("/");
  for (const word of sample.answers.slice(0, -1)) await submit(page, word);
  const open = button(page, "Ergebnis teilen");
  await expect(open).toBeHidden();
  await page.clock.pauseAt(new Date("2026-04-10T22:00:00Z"));
  await enter(page, "WARTENS");
  await button(page, "Wort prüfen").evaluate((check) => {
    (check as HTMLButtonElement).click();
    for (const animation of document.getAnimations()) animation.pause();
  });
  await expect(open).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeFocused();
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await open.scrollIntoViewIfNeeded();
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const image = dialog.getByRole("img", { name: /10.04.2026, 80 Punkte/ });
  const back = button(page, "Zurück");
  const send = button(page, "Teilen");
  await expect(image).toBeVisible();
  await expect(dialog.getByRole("button")).toHaveCount(2);
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await expect(back).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(send).toBeFocused();
  await image.tap();
  await expect(dialog).toBeVisible();
  for (const [width, height, size] of [
    [320, 568, 100],
    [320, 400, 200],
    [390, 844, 200],
    [568, 320, 200],
    [844, 390, 200],
  ]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await expect(image).toBeInViewport({ ratio: 1 });
    const picture = await image.boundingBox();
    if (!picture) throw new Error("Missing picture");
    for (const action of [back, send]) {
      await expect(action).toBeInViewport({ ratio: 1 });
      const box = await action.boundingBox();
      if (!box) throw new Error("Missing action");
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(
        picture.y + picture.height <= box.y ||
          picture.x + picture.width <= box.x,
      ).toBe(true);
    }
  }
  await back.press("Enter");
  await expect(open).toBeFocused();
});

test("cancelling the share sheet after midnight keeps yesterday's result until an app switch", async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  const dialog = await openPreview(page);
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: async () => {
        window.dispatchEvent(new FocusEvent("blur"));
        window.dispatchEvent(new FocusEvent("focus"));
        throw new DOMException("Cancelled", "AbortError");
      },
    });
  });
  await button(page, "Teilen").tap();
  await expect(dialog.getByRole("status")).toHaveText("");
  await expect(dialog.getByRole("img", { name: /10.04.2026/ })).toBeVisible();
  await switchApp(page, "hidden");
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
  expect(downloads).toEqual([]);
});

test("a late share failure cannot interrupt a different result or today's draft", async ({
  page,
}) => {
  test.slow();
  await openPreview(page);
  await page.clock.setFixedTime(new Date("2026-03-29T12:00:00Z"));
  await page.reload();
  for (const word of sample.answers) await submit(page, word, "E");
  await page.clock.setFixedTime(new Date("2026-04-11T12:00:00Z"));
  await page.reload();
  await enter(page, "HAM", "H");
  const history = await openHistory(page);
  const open = history.getByRole("button", { name: "Ergebnis teilen" });
  await open.tap();
  const sheet = await page.evaluateHandle(() => {
    const request = Promise.withResolvers<void>();
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", { value: () => request.promise });
    return request;
  });
  await button(page, "Teilen").tap();
  await page.keyboard.press("Escape");
  await history.getByRole("combobox").selectOption("29.03.2026");
  await open.tap();
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  await expect(dialog.getByRole("img", { name: /29.03.2026/ })).toBeVisible();
  await sheet.evaluate((request) =>
    request.reject(new DOMException("Denied", "NotAllowedError")),
  );
  await expect(dialog.getByRole("status")).toHaveText("");
  await expect(button(page, "Zurück")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await button(page, "Schließen").tap();
  await expect(page.getByText("HAM", { exact: true })).toBeVisible();
});
