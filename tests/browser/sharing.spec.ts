import { gunzipSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import fixture from "../fixtures/editions/1.json" with { type: "json" };
import { sampleSpielzettel as sample } from "../spielzettel.ts";
import { button, enter, openHistory, submit } from "./play-round.ts";
import { scanSpielzettel } from "./scan-spielzettel.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

async function sendPicture(page: Page) {
  const calls = await page.evaluateHandle(() => {
    const calls: ShareData[] = [];
    Object.defineProperties(navigator, {
      canShare: { value: (data: ShareData) => data.files?.length === 1 },
      share: {
        value: async (data: ShareData) => {
          calls.push(data);
        },
      },
    });
    return calls;
  });
  const preview = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const picture = preview.getByRole("img", {
    name: "Astrein, 30.03.2026, 80 Punkte, 12 Wörter, 1 Isogramm",
  });
  await expect(picture).toBeVisible();
  await button(page, "Teilen").tap();
  const file = await calls.evaluate(([data, ...rest]) => {
    const file = data.files?.[0];
    if (!(file instanceof File)) throw new Error("Missing shared picture");
    return {
      calls: rest.length + 1,
      keys: Object.keys(data),
      files: data.files?.length,
      type: file.type,
      src: URL.createObjectURL(file),
    };
  });
  expect(file).toMatchObject({
    calls: 1,
    keys: ["files"],
    files: 1,
    type: "image/png",
  });
  expect(
    await picture.evaluate(async (img: HTMLImageElement, src) => {
      const bytes = async (url: string) =>
        new Uint8Array(await (await fetch(url)).arrayBuffer());
      const a = await bytes(img.src);
      const b = await bytes(src);
      return a.length === b.length && a.every((byte, i) => byte === b[i]);
    }, file.src),
  ).toBe(true);
  const link = await scanSpielzettel(page, file.src);
  expect(link.split("#")[0]).toBe(new URL("/?runde=1", page.url()).href);
  const bytes = Buffer.from(new URL(link).hash.slice(3), "base64url");
  expect(JSON.parse(gunzipSync(bytes).toString())).toEqual(sample);
  for (const width of [390, 320]) {
    expect(await scanSpielzettel(page, file.src, width)).toEqual(link);
  }
  return link;
}

test("a family member scans the shared PNG and an offline reshare preserves the round after a corpus change", async ({
  browser,
  context,
  page,
}) => {
  test.slow();
  let puzzle = {
    ...fixture,
    pool: [{ letters: sample.letters, center: sample.center }],
  };
  await page.route("**/activation.json", (route) =>
    route.fulfill({ json: { active: fixture.edition } }),
  );
  await page.route("**/editions/1.json", (route) =>
    route.fulfill({ json: puzzle }),
  );
  await page.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
  await page.goto("/");
  let next = 0;
  for (const event of sample.details.events) {
    if (event === "M") await button(page, "Buchstaben mischen").tap();
    if (event === "R") await submit(page, "SSSS");
    if (event === "D") await submit(page, "WASSER");
    if (event === "A") {
      if (next === sample.answers.length - 1) {
        await expect(button(page, "Ergebnis teilen")).toBeHidden();
        await page.clock.fastForward(420000);
      }
      await submit(page, sample.answers[next++]);
    }
  }
  await expect(page.getByText("80 / 80")).toBeVisible();
  await button(page, "Ergebnis teilen").tap();
  const link = await sendPicture(page);

  const recipient = await browser.newPage({
    hasTouch: true,
    serviceWorkers: "block",
  });
  await recipient.route("**/activation.json", (route) =>
    route.fulfill({ json: { active: fixture.edition } }),
  );
  await recipient.route("**/editions/1.json", (route) =>
    route.fulfill({ json: puzzle }),
  );
  await recipient.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
  await recipient.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
  await recipient.goto(new URL("/", link).href);
  await submit(recipient, "ERNST");
  await enter(recipient, "ST");
  const saved = () => recipient.evaluate(() => ({ ...localStorage }));
  const before = await saved();
  await recipient.goto(link);
  const main = recipient.getByRole("main");
  for (const total of [
    "30.03.2026",
    "80 Punkte",
    "12 Wörter",
    "1 Isogramm",
    "7 Minuten · 6× gemischt · 3× doppelt · 3× abgelehnt",
  ])
    await expect(main).toContainText(total);
  await expect(main).not.toContainText("WASSER");
  await expect(main.getByRole("list")).toHaveCount(0);
  await button(recipient, "Wörter zeigen").press("Enter");
  await expect(main.getByRole("listitem")).toHaveText([
    "WASSER+6",
    "STERNWARTE+10",
    "STRASSEN+8",
    "TASSEN+6",
    "WESEN+5",
    "WESTEN+6",
    "STERNE+6",
    "TASTEN+6",
    "NESTER+6",
    "TESTEN+6",
    "ERNST+5",
    "WARTENS+10",
  ]);
  expect(await saved()).toEqual(before);
  await recipient.getByRole("link", { name: "Zum eigenen Spiel" }).tap();
  await expect(recipient.getByText("5 / 80")).toBeVisible();
  await expect(recipient.getByText("ST", { exact: true })).toBeVisible();
  await recipient.close();

  // The new corpus replaces one of yesterday's answers.
  puzzle = {
    ...fixture,
    pool: [{ letters: sample.letters, center: sample.center }],
    corpus: [
      "AAAS",
      "SSSSSS",
      ...fixture.corpus.filter((word) => word !== "WASSER"),
    ],
  };
  await page.clock.fastForward(86400000);
  await page.reload();
  await submit(page, "AAAS");
  await expect(page.getByText("1 / 80")).toBeVisible();
  await page.unrouteAll();
  await context.setOffline(true);
  const requests: string[] = [];
  context.on("request", (request) => {
    if (request.url().startsWith("http")) requests.push(request.url());
  });
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  const history = await openHistory(page);
  await expect(history).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await sendPicture(page);
  expect(requests).toEqual([]);
});
