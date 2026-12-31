import { gzipSync } from "node:zlib";
import { expect, type Locator, type Page } from "@playwright/test";

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const helpButton = (page: Page) =>
  page.getByRole("button", { name: /Spielhilfe/ });
export const tile = (page: Page, letter: string, center = "S") =>
  button(page, letter === center ? `${center}, Pflichtbuchstabe` : letter);

// On macOS, Option-Tab includes buttons and links in WebKit’s keyboard navigation.
export function pressTab(page: Page, browserName: string) {
  return page.keyboard.press(
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab",
  );
}

export const pager = (page: Page) => ({
  previous: button(page, "Vorige Seite"),
  next: button(page, "Nächste Seite"),
  announcement: page.getByRole("status", { name: "Wörterliste" }),
});

export async function enter(page: Page, word: string, center = "S") {
  for (const letter of word) await tile(page, letter, center).tap();
}

export async function submit(page: Page, word: string, center = "S") {
  await enter(page, word, center);
  await button(page, "Wort prüfen").tap();
}

export async function openHistory(page: Page) {
  await helpButton(page).tap();
  await button(page, "Deine Ergebnisse").tap();
  return page.getByRole("dialog", { name: "Deine Ergebnisse" });
}

export async function comparisonLines(column: Locator, count: string) {
  function lines(text: Locator) {
    return text.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node);
      const centers: number[] = [];
      for (const rect of range.getClientRects()) {
        if (!rect.width) continue;
        if (rect.left < box.left || rect.right > box.right)
          throw new Error(`Text overflows: ${node.textContent}`);
        centers.push(rect.top + rect.height / 2);
      }
      return centers;
    });
  }

  return {
    count: await lines(column.getByText(count, { exact: true })),
    stats: await lines(column.getByText(/Punkte/)),
  };
}

export function link(record: unknown, route = 1) {
  return `/?runde=${route}#z=${gzipSync(JSON.stringify(record)).toString("base64url")}`;
}

// Headless tabs stay visible. Supply the browser's app-switch events explicitly.
export async function switchApp(page: Page, state: "hidden" | "visible") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      value,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

export const firstTwelve = [
  "WASSER",
  "STERNWARTE",
  "STRASSEN",
  "RASEN",
  "TASSEN",
  "WESEN",
  "WESTEN",
  "STERNE",
  "TASTEN",
  "NESTER",
  "TESTEN",
  "ERNST",
];

export const optimalRows = [
  "STRASSENRENNEN+14",
  "WASSERSTRASSE+13",
  "RASTSTAETTEN+12",
  "WESTERNSTARS+12",
  "WARNEST+10",
  "WARTENS+10",
  "ENTERTASTE+10",
];

export const cobalt = "rgb(25, 56, 152)";
export const coral = "rgb(250, 94, 64)";

export function draftInk(page: Page) {
  return page.locator("#draft > svg .glyph").evaluateAll((nodes) => {
    // All strokes drawn at the same screen origin belong to one letter.
    const strokes = nodes.filter((node) => node instanceof SVGGeometryElement);
    const letters = Map.groupBy(strokes, (stroke) => stroke.getScreenCTM()?.e);
    return [...letters.values()]
      .map((parts) => {
        const colors = new Set(
          parts.map((part) => getComputedStyle(part).stroke),
        );
        if (colors.size !== 1)
          throw new Error("Mixed ink within a draft letter");
        const boxes = parts.map((part) => part.getBoundingClientRect());
        const top = Math.min(...boxes.map((box) => box.top));
        const bottom = Math.max(...boxes.map((box) => box.bottom));
        return {
          left: Math.min(...boxes.map((box) => box.left)),
          right: Math.max(...boxes.map((box) => box.right)),
          top,
          bottom,
          y: (top + bottom) / 2,
          color: [...colors][0],
        };
      })
      .sort((a, b) => a.left - b.left);
  });
}

export async function rowInk(row: Locator) {
  const marks = await row.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const ink = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.parentElement) continue;
      const style = getComputedStyle(text.parentElement);
      for (const [i, letter] of [...(text.textContent ?? "")].entries()) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const { bottom, right } = range.getBoundingClientRect();
        ink.push({
          letter,
          bottom,
          right,
          color: style.color,
          background: style.backgroundColor,
          font: style.fontFamily,
        });
      }
    }
    return ink;
  });
  return {
    marks,
    colors: new Set(marks.map((mark) => mark.color)),
    accentedLetters: marks
      .filter(
        (mark) => mark.color === coral || mark.color === "rgb(198, 57, 37)",
      )
      .map((mark) => mark.letter)
      .join(""),
  };
}

export function denyWrites(prefix: string) {
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key.startsWith(prefix))
      throw new DOMException("Storage full", "QuotaExceededError");
    write.call(this, key, value);
  };
  return () => {
    Storage.prototype.setItem = write;
  };
}

export function seekDraft(page: Page, time: number) {
  return page.locator("#draft").evaluate((draft, time) => {
    for (const animation of draft.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = time;
    }
  }, time);
}

// Sample the actual painted columns, including clipping and layer order.
export async function paintedWord(page: Page, time: number) {
  await seekDraft(page, time);
  const png = await page.locator("#draft > svg").screenshot();
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const { width, height } = image;
    const ctx = new OffscreenCanvas(width, height).getContext("2d");
    if (!ctx) throw new Error("Missing canvas");
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const paw: number[] = [];
    const mint: number[] = [];
    const ink: number[] = [];
    for (let i = 0; i < pixels.length; i += 4) {
      const x = (i / 4) % width;
      const [r, g, b] = pixels.subarray(i, i + 3);
      if (r < 20 && g < 20 && b < 20) paw.push(x);
      if (r === 164 && g === 222 && b === 199) mint.push(x);
      if (r === 25 && g === 56 && b === 152) ink.push(x);
    }
    return {
      middle: width / 2,
      paw: paw.length ? (Math.min(...paw) + Math.max(...paw)) / 2 : null,
      mint: Math.max(-1, ...mint),
      ink: Math.max(-1, ...ink),
    };
  }, png.toString("base64"));
}

// Measure the requested characters, including wrapped lines and accented
// letters. Only the pointer creates or changes the browser selection.
export async function dragText(target: Locator, text: string) {
  await target.scrollIntoViewIfNeeded();
  const { start, end } = await target.evaluate((node, text) => {
    const offset = node.textContent?.indexOf(text) ?? -1;
    if (offset === -1) throw new Error(`Missing text: ${text}`);
    function edge(index: number, last: boolean) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let part = walker.nextNode(); part; part = walker.nextNode()) {
        const length = part.textContent?.length ?? 0;
        if (index < length) {
          const range = document.createRange();
          range.setStart(part, index);
          range.setEnd(part, index + 1);
          const box = range.getBoundingClientRect();
          return {
            x: last ? box.right - 1 : box.left + 1,
            y: box.top + box.height / 2,
          };
        }
        index -= length;
      }
      throw new Error("Missing letter");
    }
    return {
      start: edge(offset, false),
      end: edge(offset + text.length - 1, true),
    };
  }, text);
  await dragSelection(target.page(), start, end, text);
}

export async function dragSelection(
  page: Page,
  start: { x: number; y: number },
  end: { x: number; y: number },
  text: string,
) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(text);
}
