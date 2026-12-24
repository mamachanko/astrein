import { expect, type Page, test } from "@playwright/test";
import { drawPuzzle } from "../../rules/daily.ts";
import { countIsograms, resultAnswers, Round } from "../../rules/round.ts";
import { example, verifyPublished } from "../../tools/decoder/verify.ts";
import { downloadEdition } from "../../tools/editions/read.ts";
import fixture from "../fixtures/editions/1.json" with { type: "json" };
import * as rehearsal from "../share-example.ts";
import { button, openHistory, submit } from "./play-round.ts";

const verify = process.env.ASTREIN_VERIFY_SHARING === "1";
const repository = "mamachanko/astrein";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

async function copyAndCheckSharing(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Dein Ergebnis" });
  const preview = dialog.getByRole("region", { name: "Nachricht" });
  const actions = await page.evaluateHandle(() => {
    const copied: string[] = [];
    const shared: ShareData[] = [];
    Object.defineProperties(navigator, {
      clipboard: {
        value: {
          writeText: async (text: string) => {
            copied.push(text);
          },
        },
      },
      share: {
        value: async (data: ShareData) => {
          shared.push(data);
        },
      },
    });
    return { copied, shared };
  });
  await button(page, "Kopieren").tap();
  await expect(dialog.getByRole("status")).toHaveText("Kopiert");
  await button(page, "Teilen").tap();
  const {
    copied: [text],
    shared,
  } = await actions.jsonValue();
  expect(shared).toEqual([{ text }]);
  expect(await preview.textContent()).toBe(text);
  await expect(preview.getByRole("link")).toHaveAttribute(
    "href",
    "https://astrein.maxbrauer.com",
  );
  return text;
}

test("an offline reshare keeps the original answers after the corpus changes", async ({
  context,
  page,
}) => {
  test.setTimeout(120_000);
  const { expected, share, block } = verify ? example : rehearsal;
  const { puzzleDate, edition, letters, center, answers } = expected;
  const original = verify
    ? await downloadEdition(repository, edition)
    : fixture;
  let active = edition;
  await page.route("**/activation.json", (route) =>
    route.fulfill({ json: { active } }),
  );
  await page.route(`**/editions/${edition}.json`, (route) =>
    route.fulfill({ json: original }),
  );
  await page.clock.setFixedTime(new Date(`${puzzleDate}T12:00Z`));
  await page.goto("/");
  for (const { word } of answers.slice(0, -1)) await submit(page, word);
  await expect(button(page, "Ergebnis teilen")).toBeHidden();
  await submit(page, answers[answers.length - 1].word);
  await expect(page.getByText("80 / 80")).toBeVisible();
  await button(page, "Ergebnis teilen").tap();
  const copied = await copyAndCheckSharing(page);
  expect(copied).toBe(share);

  // The same board gains a spelling before every previous solution.
  active = 65024;
  await page.route(`**/editions/${active}.json`, (route) =>
    route.fulfill({
      json: {
        edition: active,
        draw: original.draw,
        notices: "Example",
        pool: [{ letters, center }],
        corpus: ["AAAS", ...original.corpus],
      },
    }),
  );
  await page.clock.setFixedTime(new Date("2026-03-31T12:00Z"));
  await page.reload();
  await submit(page, "AAAS");
  await expect(page.getByText("1 / 80")).toBeVisible();

  await page.unrouteAll();
  await context.setOffline(true);
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  const history = await openHistory(page);
  await expect(history).toContainText(`Ausgabe ${edition}`);
  await expect(history).toContainText("80 Punkte · 12 Wörter · 1 Isogramm");
  await expect(history.getByRole("listitem").first()).toContainText(
    answers[0].word,
  );
  await expect(history.getByLabel("Fingerabdruck")).toHaveText(block);
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  const resent = await copyAndCheckSharing(page);
  expect(resent).toBe(copied);
  expect(requests).toEqual([]);

  if (verify)
    await verifyPublished({ share: copied, block, expected, reshare: resent });
});

// Exercise the exact edition files in the release build as well as the
// permanent, independently checked example. Only use past puzzle dates.
test("every playable edition produces a readable result", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const { active, pending } = await (
    await request.get("/activation.json")
  ).json();
  for (const edition of pending ? [active, pending.edition] : [active]) {
    const puzzleDate = edition === active ? "2026-03-29" : "2026-03-30";
    if (edition !== active) {
      await page.route("**/activation.json", (route) =>
        route.fulfill({ json: { active: edition } }),
      );
    }
    await page.clock.setFixedTime(new Date(`${puzzleDate}T12:00Z`));
    const download = page.waitForResponse(`**/editions/${edition}.json`);
    await page.goto("/");
    const data = await (await download).json();
    const puzzle = drawPuzzle(
      { ...data, corpus: new Set<string>(data.corpus) },
      puzzleDate,
    );
    const round = new Round(puzzle);
    for (const word of puzzle.solutions.sort((a, b) => b.length - a.length)) {
      round.submit(word);
      await submit(page, word, puzzle.center);
      if (round.finished) break;
    }
    await button(page, "Ergebnis teilen").tap();
    const share = await copyAndCheckSharing(page);
    const answers = resultAnswers(round);
    const expected = {
      puzzleDate,
      edition,
      letters: puzzle.letters,
      center: puzzle.center,
      score: round.score,
      wordCount: answers.length,
      isogramCount: countIsograms(answers),
      answers,
      warnings: [],
    };
    const lines = share.split("\n");
    expect(lines.slice(0, 5)).toEqual([
      "https://astrein.maxbrauer.com",
      puzzleDate.split("-").reverse().join("."),
      `${expected.score}P · ${expected.wordCount}W · ${expected.isogramCount}I`,
      "🐾",
      "",
    ]);
    const block = lines.slice(5).join("\n");
    expect(block).toMatch(/^[⠁-⣿]{7}(\n[⠁-⣿]{7}){2,}$/u);
    if (verify) await verifyPublished({ share, block, expected });
  }
});
