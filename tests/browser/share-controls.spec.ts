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

const shareButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Ergebnis teilen" });

async function finishRound(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-04-10T12:00:00Z"));
  await page.goto("/");
  for (const word of sample.answers) await submit(page, word);
}

test("unavailable or failed file sharing offers one picture for saving and allows a retry", async ({
  page,
}) => {
  await finishRound(page);
  const share = shareButton(page);
  const status = page.getByRole("main").getByRole("status").last();
  const picture = status.getByRole("img", {
    name: "Astrein, 10.04.2026, 80 Punkte, 12 Wörter, 1 Isogramm",
  });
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
    if (outcome === "success") {
      await share.tap();
      await expect(status).toHaveText("Geteilt");
      await expect(picture).toHaveCount(0);
    } else {
      const download = page.waitForEvent("download");
      await share.press("Enter");
      const saved = await download;
      expect(saved.suggestedFilename()).toBe("Astrein-2026-04-10.png");
      await expect(status).toContainText("speichern");
      await expect(picture).toBeVisible();
      await expect(picture).toHaveCSS("pointer-events", "auto");
      const png = await picture.evaluate(async (img: HTMLImageElement) =>
        Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())),
      );
      expect(await readFile(await saved.path())).toEqual(Buffer.from(png));
    }
    if (outcome === "failed") {
      await page.setViewportSize({ width: 320, height: 400 });
      await page.addStyleTag({ content: ":root {font-size: 200%}" });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
    }
    expect(await calls.evaluate((calls) => calls.length)).toBe(
      outcome === "failed" || outcome === "success" ? 1 : 0,
    );
  }
});

test("a picture that cannot be drawn says so and works on the next tap", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const draw = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = (callback) => {
      HTMLCanvasElement.prototype.toBlob = draw;
      callback(null);
    };
  });
  await finishRound(page);
  const status = page.getByRole("main").getByRole("status").last();
  await shareButton(page).tap();
  await expect(status).toContainText("versuche es erneut");
  const download = page.waitForEvent("download");
  await shareButton(page).tap();
  expect((await download).suggestedFilename()).toBe("Astrein-2026-04-10.png");
});

test("tapping again while the picture is being drawn still shares it once", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const draw = HTMLCanvasElement.prototype.toBlob;
    const ready = new Promise((resolve) =>
      window.addEventListener("ready", resolve, { once: true }),
    );
    HTMLCanvasElement.prototype.toBlob = async function (...args) {
      await ready;
      draw.apply(this, args);
    };
  });
  await finishRound(page);
  const calls = await page.evaluateHandle(() => {
    const calls: ShareData[] = [];
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: { value: async (data: ShareData) => calls.push(data) },
    });
    return calls;
  });
  await shareButton(page).tap();
  await shareButton(page).tap();
  await page.evaluate(() => window.dispatchEvent(new Event("ready")));
  await expect(page.getByRole("main").getByRole("status").last()).toHaveText(
    "Geteilt",
  );
  expect(await calls.evaluate((calls) => calls.length)).toBe(1);
});

test("one tap opens the share sheet after midnight, and the button stays reachable with large text", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-04-10T21:58:00Z") });
  await page.goto("/");
  for (const word of sample.answers.slice(0, -1)) await submit(page, word);
  const share = shareButton(page);
  await expect(share).toBeHidden();
  await page.clock.pauseAt(new Date("2026-04-10T22:00:00Z"));
  await enter(page, "WARTENS");
  await button(page, "Wort prüfen").evaluate((check) => {
    (check as HTMLButtonElement).click();
    for (const animation of document.getAnimations()) animation.pause();
  });
  await expect(share).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeFocused();
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await expect(share).toHaveText("");
  const files = await page.evaluateHandle(() => {
    const files: string[] = [];
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: {
        value: async (data: ShareData) => {
          files.push(...(data.files ?? []).map(({ name }) => name));
        },
      },
    });
    return files;
  });
  await share.press("Enter");
  await expect
    .poll(() => files.evaluate((names) => [...names]))
    .toEqual(["Astrein-2026-04-10.png"]);
  await expect(share).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const [width, height, size] of [
    [320, 568, 100],
    [320, 400, 200],
    [390, 844, 200],
    [568, 320, 200],
    [844, 390, 200],
  ]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await share.scrollIntoViewIfNeeded();
    await expect(share).toBeInViewport({ ratio: 1 });
    const box = await share.boundingBox();
    if (!box) throw new Error("Missing share button");
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test("cancelling the share sheet after midnight keeps yesterday's result until an app switch", async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  await finishRound(page);
  await page.clock.setFixedTime(new Date("2026-04-10T22:00:00Z"));
  const cancelled = await page.evaluateHandle(() => {
    const cancelled: string[] = [];
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: async () => {
        window.dispatchEvent(new FocusEvent("blur"));
        window.dispatchEvent(new FocusEvent("focus"));
        cancelled.push("sheet");
        throw new DOMException("Cancelled", "AbortError");
      },
    });
    return cancelled;
  });
  await shareButton(page).tap();
  await expect.poll(() => cancelled.evaluate((list) => list.length)).toBe(1);
  await expect(page.getByRole("main").getByRole("status").last()).toBeEmpty();
  await expect(
    page.getByRole("heading", { name: "Perfekt gespielt!" }),
  ).toBeVisible();
  await switchApp(page, "hidden");
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
  expect(downloads).toEqual([]);
});

test("a late share failure cannot interrupt a different result or today's draft", async ({
  page,
}) => {
  test.slow();
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  await finishRound(page);
  await page.clock.setFixedTime(new Date("2026-03-29T12:00:00Z"));
  await page.reload();
  for (const word of sample.answers) await submit(page, word, "E");
  await page.clock.setFixedTime(new Date("2026-04-11T12:00:00Z"));
  await page.reload();
  await enter(page, "HAM", "H");
  const history = await openHistory(page);
  const sheet = await page.evaluateHandle(() => {
    const request = Promise.withResolvers<void>();
    const sheet = { files: [] as string[], reject: request.reject };
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: (data: ShareData) => {
        sheet.files.push(...(data.files ?? []).map(({ name }) => name));
        return request.promise;
      },
    });
    return sheet;
  });
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await expect
    .poll(() => sheet.evaluate(({ files }) => [...files]))
    .toEqual(["Astrein-2026-04-10.png"]);
  await history.getByRole("combobox").selectOption("29.03.2026");
  await sheet.evaluate(({ reject }) =>
    reject(new DOMException("Denied", "NotAllowedError")),
  );
  await expect(history.getByRole("status").first()).toBeEmpty();
  await expect(history.getByRole("img", { name: /10.04.2026/ })).toHaveCount(0);
  expect(downloads).toEqual([]);
  await page.keyboard.press("Escape");
  await button(page, "Schließen").tap();
  await expect(page.getByText("HAM", { exact: true })).toBeVisible();
});
