import { gunzipSync } from "node:zlib";
import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Spielzettel } from "../../rules/spielzettel.ts";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import {
  comparisonSpielzettel as sample,
  sampleSpielzettel as legacy,
} from "../spielzettel.ts";
import {
  button,
  denyWrites,
  enter,
  openHistory,
  optimalRows,
  submit,
} from "./play-round.ts";
import { scanSpielzettel } from "./scan-spielzettel.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

const hiddenOptimum = /7\s*Wörter|81 Punkte|2 Isogramme|✦✦|STRASSENRENNEN/;

async function sendPicture(
  page: Page,
  view: Locator,
  expected: Spielzettel = sample,
) {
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
  await view.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await expect.poll(() => calls.evaluate((calls) => calls.length)).toBe(1);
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
  const link = await scanSpielzettel(page, file.src);
  expect(link.split("#")[0]).toBe(
    new URL(`/?runde=${expected.v}`, page.url()).href,
  );
  const bytes = Buffer.from(new URL(link).hash.slice(3), "base64url");
  expect(JSON.parse(gunzipSync(bytes).toString())).toEqual(expected);
  for (const width of [390, 320]) {
    expect(await scanSpielzettel(page, file.src, width)).toEqual(link);
  }
  return link;
}

async function revealExample(page: Page) {
  await button(page, "Optimale Lösung").tap();
  const optimum = page.getByRole("region", { name: "Optimum" });
  await expect(optimum).toContainText(/7\s*Wörter\s*81 Punkte\s*✦✦/);
  const example = page.getByRole("list", { name: "Optimale Lösung" });
  await expect(example.getByRole("listitem")).toHaveText(optimalRows);
}

const puzzle = {
  ...exampleGame(dailyExamples[1]),
  corpus: [...new Set([...sample.answers, ...sample.optimal])].sort(),
};

async function playExample(page: Page) {
  await page.route("**/game.json", (route) => route.fulfill({ json: puzzle }));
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
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
}

test("a family member scans the shared PNG and an offline reshare preserves the round after a corpus change", async ({
  browser,
  context,
  page,
}) => {
  test.slow();
  await playExample(page);
  const link = await sendPicture(page, page.getByRole("main"));

  const recipient = await browser.newPage({
    hasTouch: true,
    viewport: { width: 320, height: 568 },
    serviceWorkers: "block",
  });
  await recipient.route("**/game.json", (route) =>
    route.fulfill({ json: puzzle }),
  );
  await recipient.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
  await recipient.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
  await recipient.goto(new URL("/", link).href);
  await submit(recipient, "ERNST");
  await enter(recipient, "ST");
  await recipient.evaluate(
    (record) =>
      localStorage.setItem(
        `astrein.result.${record.date}`,
        JSON.stringify(record),
      ),
    { ...legacy, date: "2026-03-29" },
  );
  const gameRequests: string[] = [];
  recipient.on("request", (request) => {
    if (request.resourceType() === "fetch") gameRequests.push(request.url());
  });
  const saved = () => recipient.evaluate(() => ({ ...localStorage }));
  const before = await saved();
  await recipient.goto(link);
  const main = recipient.getByRole("main");
  for (const total of [
    "30.03.2026",
    "12 Wörter",
    "80 Punkte ✦",
    "Spielverlauf · 7 Min.",
  ])
    await expect(main).toContainText(total, { useInnerText: true });
  const optimum = main.getByRole("region", { name: "Optimum" });
  const played = main.getByRole("list", { name: "Gespielte Wörter" });
  await expect(optimum).toContainText("Erst nach dem Aufdecken");
  await expect(main).not.toContainText(hiddenOptimum);
  expect(await main.ariaSnapshot()).not.toMatch(hiddenOptimum);
  await expect(main).not.toContainText("WASSER");
  await expect(main.getByRole("list")).toHaveCount(0);
  await button(recipient, "Gespielte Wörter").press("Enter");
  expect(await main.ariaSnapshot()).not.toMatch(hiddenOptimum);
  await expect(played.getByRole("listitem")).toHaveText([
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
  await revealExample(recipient);
  await expect(played).toBeVisible();
  await button(recipient, "Optimale Lösung").tap();
  await expect(optimum).toContainText("?");
  expect(await main.ariaSnapshot()).not.toMatch(hiddenOptimum);
  await expect(played).toBeVisible();
  expect(await saved()).toEqual(before);

  // The new corpus removes both a played word and the strongest example word.
  const updated = {
    ...puzzle,
    corpus: [
      "AAAS",
      "SSSSSS",
      ...puzzle.corpus.filter(
        (word) => word !== "WASSER" && word !== "STRASSENRENNEN",
      ),
    ],
  };
  await page.route("**/game.json", (route) => route.fulfill({ json: updated }));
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
  await expect(history.getByRole("region", { name: "Du" })).toContainText(
    /12\s*Wörter\s*80 Punkte\s*✦$/,
  );
  await history
    .getByRole("button", { name: "Du und Optimum vergleichen" })
    .tap();
  await expect(
    history.getByRole("list", { name: "Deine Wörter" }),
  ).toContainText("WASSER");
  await expect(
    history.getByRole("list", { name: "Optimale Lösung" }),
  ).toContainText("STRASSENRENNEN");
  await history.getByRole("button", { name: "Spielverlauf, 7 Minuten" }).tap();
  await history
    .getByRole("button", { name: /Spielzüge:/ })
    .first()
    .tap();
  const reshare = await sendPicture(page, history);
  expect(reshare).toBe(link);
  expect(requests).toEqual([]);

  // Leave the document first. Navigating to its current fragment keeps the open lists.
  await recipient.goto("about:blank");
  await recipient.goto(reshare);
  await expect(optimum).toContainText("?");
  await expect(main.getByRole("list")).toHaveCount(0);
  await revealExample(recipient);
  await expect(played).toHaveCount(0);
  expect(gameRequests).toEqual([]);
  expect(await saved()).toEqual(before);
  await recipient.getByRole("link", { name: "Zum eigenen Spiel" }).tap();
  await expect(recipient.getByText("5 / 80")).toBeVisible();
  await expect(recipient.getByText("ST", { exact: true })).toBeVisible();
  expect(await saved()).toEqual(before);
  await recipient.close();
});

test("the unsaved finish can send both lists immediately from memory", async ({
  page,
}) => {
  await page.addInitScript(denyWrites, "astrein.result.");
  await playExample(page);
  await expect(page.getByRole("alert")).toContainText("Ergebnis fehlt");
  await sendPicture(page, page.getByRole("main"));
});

async function openSaved(page: Page, record: Spielzettel) {
  await page.clock.setFixedTime(new Date("2026-03-31T12:00:00Z"));
  await page.goto("/");
  await page.evaluate(
    (record) =>
      localStorage.setItem(
        `astrein.result.${record.date}`,
        JSON.stringify(record),
      ),
    record,
  );
  return openHistory(page);
}

test("an older result still shares a readable version one picture without a benchmark", async ({
  page,
}) => {
  const history = await openSaved(page, legacy);
  const link = await sendPicture(page, history, legacy);
  await page.goto(link);
  await button(page, "Wörter zeigen").tap();
  await expect(page.getByRole("listitem").last()).toHaveText("WARTENS+10");
  await expect(page.getByRole("main")).not.toContainText(
    /Optimum|Perfekt gespielt/,
  );
});

test("only the shared copy replaces an oversized event sequence with counts", async ({
  page,
}) => {
  // All six-event combinations put 1,458 of each event into a long, varied sequence.
  const activity = Array.from({ length: 3 ** 6 }, (_, index) =>
    index
      .toString(3)
      .padStart(6, "0")
      .replace(/\d/g, (digit) => "MDR"[Number(digit)]),
  ).join("");
  const record = {
    ...sample,
    details: { minutes: 45, events: `A${activity}${"A".repeat(11)}` },
  };
  const history = await openSaved(page, record);
  await sendPicture(page, history, {
    ...sample,
    details: {
      minutes: 45,
      counts: { shuffles: 1458, duplicates: 1458, rejected: 1458 },
    },
  });
  const saved = await page.evaluate(
    (date) => localStorage.getItem(`astrein.result.${date}`),
    record.date,
  );
  expect(saved).toBe(JSON.stringify(record));
});
