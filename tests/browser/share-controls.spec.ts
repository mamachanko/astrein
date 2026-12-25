import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import fixture from "../fixtures/editions/1.json" with { type: "json" };
import { fingerprintExample } from "../fingerprint-example.ts";
import { block, expected, share } from "../share-example.ts";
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
  await page.route("**/activation.json", (route) =>
    route.fulfill({ json: { active: fixture.edition } }),
  );
  await page.route("**/editions/1.json", (route) =>
    route.fulfill({ json: fixture }),
  );
});

test("copy a spoiler-free result after midnight and decode it in discovery order", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-03-30T21:58:00Z") });
  await page.goto("/");
  await page.evaluate(() => {
    let text = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          text = value;
        },
        readText: async () => text,
      },
    });
  });
  for (const { word } of expected.answers.slice(0, -1))
    await submit(page, word);
  const open = button(page, "Ergebnis teilen");
  await expect(open).toBeHidden();
  await expect(button(page, "Kopieren")).toBeHidden();
  await expect(button(page, "Teilen")).toBeHidden();
  await page.clock.pauseAt(new Date("2026-03-30T22:00:00Z"));
  await enter(page, "WARTENS");
  await button(page, "Wort prüfen").evaluate((check) => {
    (check as HTMLButtonElement).click();
    for (const animation of document.getAnimations()) animation.pause();
  });
  await expect(open).toBeHidden();
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await expect(page.getByRole("heading", { name: "ASTREIN!" })).toBeFocused();
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const preview = dialog.getByRole("region", { name: "Nachricht" });
  expect(await preview.textContent()).toBe(share);
  const copy = button(page, "Kopieren");
  await expect(copy).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Teilen")).toBeInViewport({ ratio: 1 });
  await copy.tap();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(share);
  const output = execFileSync(process.execPath, ["cli/astrein.ts", "decode"], {
    input: copied,
    env: { ...process.env, ASTREIN_EDITIONS: "tests/fixtures/editions" },
    encoding: "utf8",
  });
  expect(JSON.parse(output)).toEqual(expected);
  const status = dialog.getByRole("status");
  await expect(status).toHaveText("Kopiert");
  await page.clock.fastForward(1499);
  await expect(status).toHaveText("Kopiert");
  await page.clock.fastForward(1);
  await expect(status).toHaveText("");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(page.getByRole("listitem").last()).toHaveText("WARTENS+10");
});

test("cancelling the share sheet after midnight keeps yesterday's result until an app switch", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-03-30T21:59:59Z"));
  await page.goto("/");
  for (const { word } of expected.answers.slice(0, -1))
    await submit(page, word);
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await submit(page, "WARTENS");
  await button(page, "Ergebnis teilen").tap();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: async () => {
        window.dispatchEvent(new FocusEvent("blur"));
        window.dispatchEvent(new FocusEvent("focus"));
        throw new DOMException("Cancelled", "AbortError");
      },
    });
  });
  await button(page, "Teilen").tap();
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  await expect(dialog.getByRole("status")).toHaveText("");
  expect(await dialog.getByRole("region").textContent()).toBe(share);
  await page.evaluate(() => {
    window.dispatchEvent(new FocusEvent("blur"));
    window.dispatchEvent(new FocusEvent("focus"));
  });
  await expect(tile(page, "H", "H")).toBeVisible();
});

const longResult = {
  date: "2026-12-03",
  edition: fingerprintExample.edition,
  record: {
    v: 1,
    date: "2026-12-03",
    letters: fingerprintExample.letters,
    center: fingerprintExample.center,
    answers: fingerprintExample.words,
    details: null,
  },
  fingerprint: fingerprintExample.block,
};

async function reopenResult(page: Page, date = expected.puzzleDate) {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
  await page.goto("/");
  await page.evaluate(
    (results) => {
      for (const result of results)
        localStorage.setItem(
          `astrein.result.${result.date}`,
          JSON.stringify(result),
        );
    },
    [
      longResult,
      {
        date: expected.puzzleDate,
        edition: expected.edition,
        record: {
          v: 1,
          date: expected.puzzleDate,
          letters: expected.letters,
          center: expected.center,
          answers: expected.answers.map(({ word }) => word),
          details: null,
        },
        fingerprint: block.replaceAll("\n", ""),
      },
    ],
  );
  await page.reload();
  await button(page, "Ergebnis teilen").tap();
  return page.getByRole("dialog", { name: "Dein Ergebnis" });
}

for (const outcome of ["unavailable", "unsupported"]) {
  test(`offer copy when system sharing is ${outcome}`, async ({ page }) => {
    const dialog = await reopenResult(page);
    await page.evaluate((outcome) => {
      Object.defineProperties(navigator, {
        share: {
          value: outcome === "unavailable" ? undefined : async () => undefined,
        },
        canShare: { value: () => outcome !== "unsupported" },
      });
    }, outcome);
    await button(page, "Teilen").tap();
    await expect(dialog.getByRole("status")).toHaveText("Bitte kopieren");
    await expect(button(page, "Kopieren")).toBeFocused();
    expect(await dialog.getByRole("region").textContent()).toBe(share);
  });
}

test("offer copy when sharing fails before the page returns after midnight", async ({
  page,
}) => {
  const dialog = await reopenResult(page);
  const sheet = await page.evaluateHandle(() => {
    const request = Promise.withResolvers<void>();
    Object.defineProperty(navigator, "share", { value: () => request.promise });
    return request;
  });
  await button(page, "Teilen").tap();
  await switchApp(page, "hidden");
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await sheet.evaluate((request) =>
    request.reject(new DOMException("Denied", "NotAllowedError")),
  );
  await switchApp(page, "visible");
  await expect(dialog.getByRole("status")).toHaveText("Bitte kopieren");
  await expect(button(page, "Kopieren")).toBeFocused();
  expect(await dialog.getByRole("region").textContent()).toBe(share);
  await switchApp(page, "hidden");
  await switchApp(page, "visible");
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("select the whole message when clipboard permission is denied after midnight", async ({
  page,
}) => {
  const dialog = await reopenResult(page);
  await page.clock.setFixedTime(new Date("2026-03-30T22:00:00Z"));
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          window.dispatchEvent(new FocusEvent("blur"));
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    });
  });
  await button(page, "Kopieren").tap();
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  const manual = dialog.getByRole("textbox", { name: "Text zum Kopieren" });
  await expect(manual).toBeFocused();
  const status = dialog.getByRole("status");
  await expect(status).toHaveText("Text markiert. Jetzt manuell kopieren.");
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(share);
  for (const [width, height, size] of [
    [320, 568, 100],
    [320, 400, 200],
    [568, 320, 200],
  ]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(manual).toBeInViewport({ ratio: 1 });
    const notice = await status.boundingBox();
    if (!notice) throw new Error("Missing copy instructions");
    for (const name of ["Schließen", "Kopieren", "Teilen"]) {
      const action = button(page, name);
      await expect(action).toBeInViewport({ ratio: 1 });
      const box = await action.boundingBox();
      if (!box) throw new Error("Missing action");
      expect(notice.y + notice.height).toBeLessThanOrEqual(box.y);
    }
  }
  await button(page, "Schließen").tap();
  await button(page, "Ergebnis teilen").tap();
  await expect(manual).toBeHidden();
  await expect(dialog.getByRole("status")).toHaveText("");
});

for (const outcome of ["resolve", "reject"] as const) {
  test(`an old copy request can ${outcome} without disturbing a different result`, async ({
    page,
  }) => {
    const dialog = await reopenResult(page, longResult.date);
    const copy = await page.evaluateHandle(() => {
      const request = Promise.withResolvers<void>();
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => request.promise },
      });
      return request;
    });
    await button(page, "Kopieren").tap();
    await page.keyboard.press("Escape");
    const history = await openHistory(page);
    await history.getByRole("combobox").selectOption("30.03.2026");
    await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
    await copy.evaluate((request, outcome) => request[outcome](), outcome);
    expect(await dialog.getByRole("status").textContent()).toBe("");
    await expect(dialog.getByRole("textbox")).toBeHidden();
    expect(await dialog.getByRole("region").textContent()).toBe(share);
  });
}

test("show more below only while the result overflows after resizing or rotating", async ({
  page,
}) => {
  const dialog = await reopenResult(page);
  const more = dialog.getByRole("img", { name: "Weiter unten" });
  await expect(more).toBeHidden();
  await page.setViewportSize({ width: 320, height: 400 });
  await expect(more).toBeInViewport({ ratio: 1 });
  expect(await dialog.getByRole("region").textContent()).toBe(share);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(more).toBeHidden();
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  await expect(more).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(more).toBeHidden();
});

function atMessageEnd(node: Element) {
  return (
    node.scrollTop > 0 &&
    node.scrollHeight - node.clientHeight - node.scrollTop <= 1
  );
}

test("swipe to scroll the enlarged result message", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 400 });
  const dialog = await reopenResult(page);
  await page.addStyleTag({ content: ":root {font-size: 200%}" });
  const preview = dialog.getByRole("region", { name: "Nachricht" });
  const more = dialog.getByRole("img", { name: "Weiter unten" });
  await expect(more).toBeVisible();
  const box = await preview.boundingBox();
  if (!box) throw new Error("Missing message");
  const touch = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const before = await preview.evaluate((node) => node.scrollTop);
  for (const fraction of [0.9, 0.7, 0.5, 0.3, 0.1]) {
    await touch.send("Input.dispatchTouchEvent", {
      type: fraction === 0.9 ? "touchStart" : "touchMove",
      touchPoints: [{ x, y: box.y + box.height * fraction }],
    });
  }
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(() => preview.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(before);
});

test("scroll a long saved fingerprint without moving either action, even with large text", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const dialog = await reopenResult(page, longResult.date);
  const preview = dialog.getByRole("region", { name: "Nachricht" });
  const copy = button(page, "Kopieren");
  const send = button(page, "Teilen");
  const more = dialog.getByRole("img", { name: "Weiter unten" });
  const text = await preview.textContent();
  const lines = text?.split("\n") ?? [];
  expect(lines.slice(0, 5)).toEqual([
    "https://astrein.maxbrauer.com",
    "03.12.2026",
    "80P · 80W · 0I",
    "🐾",
    "",
  ]);
  expect(lines.slice(5).join("")).toBe(fingerprintExample.block);
  for (const line of lines.slice(5)) expect(line).toHaveLength(7);

  for (const [width, height, size] of [
    [320, 568, 100],
    [390, 844, 200],
    [844, 390, 200],
    [568, 320, 200],
  ]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    await expect(preview).toBeInViewport({ ratio: 1 });
    await expect(copy).toBeInViewport({ ratio: 1 });
    await expect(send).toBeInViewport({ ratio: 1 });
    const close = await button(page, "Schließen").boundingBox();
    const message = await preview.boundingBox();
    if (!close || !message) throw new Error("Missing message or close control");
    expect(
      message.y + message.height <= close.y ||
        close.x + close.width <= message.x,
    ).toBe(true);
    await expect(more).toBeInViewport({ ratio: 1 });
    const before = [await copy.boundingBox(), await send.boundingBox()];
    await preview.getByRole("link").press("End");
    await expect.poll(() => preview.evaluate(atMessageEnd)).toBe(true);
    await expect(more).toBeHidden();
    expect(
      await preview.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    expect([await copy.boundingBox(), await send.boundingBox()]).toEqual(
      before,
    );
    await preview.getByRole("link").press("Home");
    await expect.poll(() => preview.evaluate((node) => node.scrollTop)).toBe(0);
    await expect(more).toBeInViewport({ ratio: 1 });
  }
});
