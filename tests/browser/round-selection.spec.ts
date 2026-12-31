import { expect, type Page, test } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { comparisonSpielzettel, sampleSpielzettel } from "../spielzettel.ts";
import {
  button,
  draftInk,
  dragSelection,
  dragText,
  enter,
  firstTwelve,
  helpButton,
  link,
  openHistory,
  submit,
} from "./play-round.ts";

const selected = (page: Page) =>
  page.evaluate(() => getSelection()?.toString() ?? "");

async function expectCopiedText(page: Page, text: string) {
  await page.keyboard.press("ControlOrMeta+c");
  const destination = await page.context().newPage();
  await destination.setContent(
    "<textarea></textarea><div contenteditable></div>",
  );
  const plain = destination.locator("textarea");
  await plain.press("ControlOrMeta+v");
  await expect(plain).toHaveValue(text);
  const rich = destination.locator("[contenteditable]");
  await rich.press("ControlOrMeta+v");
  await expect(rich).toHaveText(text, { useInnerText: true });
  await expect(rich.getByRole("link")).toHaveCount(0);
  const colors = await rich
    .locator("*")
    .evaluateAll((parts) => parts.map((part) => getComputedStyle(part).color));
  expect(colors).not.toContain("rgba(0, 0, 0, 0)");
  await destination.close();
}

test.use({ reducedMotion: "reduce" });

test("copying the whole page includes the title once", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await expect(helpButton(page)).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+a");
  const all = await selected(page);
  expect(all.match(/Astrein/g)).toHaveLength(1);
  if (browserName === "chromium") await expectCopiedText(page, all);
});

test("drag across the curved draft, edit it and copy the accepted spelling", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await enter(page, "STRASSE");
  await page.context().setOffline(true);
  const letters = await draftInk(page);
  const last = letters[letters.length - 1];
  await dragSelection(
    page,
    { x: letters[0].left, y: letters[0].y },
    { x: last.right, y: last.y },
    "STRASSE",
  );
  if (browserName === "chromium") await expectCopiedText(page, "STRASSE");
  await enter(page, "N");
  expect(await selected(page)).toBe("");
  await page.getByText("STRASSEN", { exact: true }).dblclick();
  expect(await selected(page)).toBe("STRASSEN");
  await page.keyboard.press("ControlOrMeta+a");
  const all = await selected(page);
  expect(all).not.toContain("Dein Wort");
  expect(all.match(/STRASSEN/g)).toHaveLength(1);
  await button(page, "Wort prüfen").tap();
  expect(await selected(page)).not.toContain("STRASSEN");
  await button(page, "1 Wort").tap();
  await page.getByText("STRASSEN", { exact: true }).dblclick();
  expect(await selected(page)).toBe("STRASSEN");
  if (browserName === "chromium") await expectCopiedText(page, "STRASSEN");
});

test("select the count without opening or closing the answer list", async ({
  page,
}) => {
  await page.goto("/");
  for (const word of firstTwelve.slice(0, 7)) await submit(page, word);
  const count = button(page, "7 Wörter");
  for (const expanded of [false, true]) {
    for (const text of ["7", "Wörter", "7 Wörter", "7 Wörter"]) {
      await dragText(count, text);
      await expect(count).toHaveAttribute("aria-expanded", String(expanded));
    }
    await count.tap();
    await expect(count).toHaveAttribute("aria-expanded", String(!expanded));
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(count).toBeDisabled();
  await page.getByText("46 / 80").click();
  await dragText(count, "7 Wörter");
});

async function openSavedFinish(page: Page) {
  const { date, instant } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.addInitScript(
    (records) => {
      for (const record of records)
        localStorage.setItem(
          `astrein.result.${record.date}`,
          JSON.stringify(record),
        );
    },
    [
      {
        ...comparisonSpielzettel,
        date,
        isograms: ["WARNEST", "WARTENS", "WENSTAR"],
      },
      sampleSpielzettel,
    ],
  );
  await page.goto("/?daily");
}

test("select comparison labels and scores under the full toggle target", async ({
  page,
}) => {
  await openSavedFinish(page);
  const toggle = button(page, "Wörter vergleichen");
  const label = toggle.getByText("Wörter vergleichen");
  const player = page.getByRole("region", { name: "Du", exact: true });
  const best = page.getByRole("region", { name: "Optimum" });
  for (const expanded of [false, true]) {
    await dragText(label, "vergleichen");
    await dragText(player, "80 Punkte");
    await dragText(best, "7");
    await dragText(label, "Wörter vergleichen");
    await dragText(label, "Wörter vergleichen");
    await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
    if (expanded) await label.tap();
    else await player.getByText("80 Punkte").tap();
    await expect(toggle).toHaveAttribute("aria-expanded", String(!expanded));
  }
  await toggle.press("Space");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
});

test("copy linked spellings in both columns, extra isograms and earlier results without a search", async ({
  page,
  context,
  browserName,
}) => {
  const searches: string[] = [];
  await context.route("https://www.duden.de/**", (route) => {
    searches.push(route.request().url());
    return route.fulfill({ body: "Duden" });
  });
  await openSavedFinish(page);
  await button(page, "Wörter vergleichen").tap();
  const played = page.getByRole("list", { name: "Deine Wörter", exact: true });
  const word = played.getByRole("link", { name: /WARTENS.*Duden/ });
  await dragText(played.getByText("+10", { exact: true }).last(), "+10");
  await dragText(played.getByText("80", { exact: true }), "80");
  await dragText(
    page
      .getByRole("list", { name: "Optimale Lösung" })
      .getByRole("link", { name: /WARTENS/ }),
    "WARTENS",
  );
  await dragText(page.getByRole("link", { name: /WENSTAR/ }), "WENSTAR");
  await dragText(word, "WARTENS");
  await dragText(word, "WARTENS");
  expect(searches).toEqual([]);
  expect(context.pages()).toHaveLength(1);
  if (browserName === "chromium") await expectCopiedText(page, "WARTENS");
  for (const activate of [
    () => word.tap(),
    () => word.getByRole("img").tap(),
    () => word.press("Enter"),
  ]) {
    const opened = context.waitForEvent("page");
    await activate();
    const tab = await opened;
    await tab.waitForLoadState();
    expect(searches.splice(0)).toEqual([
      "https://www.duden.de/suchen/dudenonline/wartens",
    ]);
    await tab.close();
  }
  const history = await openHistory(page);
  const date = history.getByRole("combobox");
  await date.selectOption("30.03.2026");
  await history
    .getByRole("button", { name: "Deine Wörter", exact: true })
    .tap();
  await dragText(history.getByRole("link", { name: /WARTENS/ }), "WARTENS");
  await expect(date).toHaveValue("30.03.2026");
  await expect(history.getByRole("region", { name: "Optimum" })).toHaveCount(0);
  expect(searches).toEqual([]);
  expect(context.pages()).toHaveLength(1);
});

test("a selected reply waits for the reader, then gives the title back", async ({
  page,
}) => {
  await page.goto("/");
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  const pet = button(page, "Roswitha anstupsen");
  await pet.tap();
  const reply = button(page, "Na, du? · Schließen");
  await dragText(reply, "Na, du?");
  await dragText(reply, "Na, du?");
  await page.clock.runFor(3000);
  await expect(reply).toBeVisible();
  expect(await selected(page)).toBe("Na, du?");
  await page.getByText("0 / 80").click();
  await page.clock.runFor(2100);
  await expect(reply).toBeHidden();
  await pet.tap();
  await dragText(reply, "du");
  await dragText(reply, "du");
  await reply.tap();
  await expect(reply).toBeHidden();
});

test("select the drawn correction and hold the rejection past its timeout", async ({
  page,
}) => {
  await page.goto("/");
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await submit(page, "WART");
  await dragText(page.getByRole("status"), "Das S fehlt");
  await submit(page, "SS");
  const rejection = page
    .getByLabel("Eingabe")
    .getByText("Nicht in der Wortliste", { exact: true });
  await dragText(rejection, "Nicht in der Wortliste");
  await page.clock.runFor(2000);
  expect(await selected(page)).toBe("Nicht in der Wortliste");
  await page.getByText("0 / 80").click();
  await page.clock.runFor(1600);
  await expect(rejection).toBeHidden();
});

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });
  test("the lettering stays painted while the paw wipes the rejected entry", async ({
    page,
  }) => {
    await page.goto("/");
    await submit(page, "WASSE");
    const rejection = page
      .getByLabel("Eingabe")
      .getByText("Nicht in der Wortliste", { exact: true });
    await dragText(rejection, "Wortliste");
    await page.waitForTimeout(1700);
    expect(await selected(page)).toBe("Wortliste");
    await expect(rejection).toHaveCSS("opacity", "1", { timeout: 300 });
  });
});

test("copy a Spielzettel disclosure and revealed words without exposing a covered solution", async ({
  page,
}) => {
  await page.goto(link(comparisonSpielzettel, 2));
  await page.addStyleTag({ content: "html {font-size: 200%}" });
  const played = button(page, "Gespielte Wörter");
  const best = button(page, "Optimale Lösung");
  await dragText(played, "Gespielte Wörter");
  await expect(played).toHaveAttribute("aria-expanded", "false");
  await played.tap();
  await dragText(page.getByText("WARTENS", { exact: true }), "WARTENS");
  await expect(best).toHaveAttribute("aria-expanded", "false");
  await best.press("Enter");
  await dragText(
    page.getByText("STRASSENRENNEN", { exact: true }),
    "STRASSENRENNEN",
  );
  await best.tap();
  await page.keyboard.press("ControlOrMeta+a");
  expect(await selected(page)).toContain("WARTENS");
  expect(await selected(page)).not.toContain("STRASSENRENNEN");
  await expect(page.getByRole("link", { name: /Duden/ })).toHaveCount(0);
  await page.goto(link(sampleSpielzettel));
  const reveal = button(page, "Wörter zeigen");
  await dragText(reveal, "zeigen");
  await expect(reveal).toHaveAttribute("aria-expanded", "false");
});

test("select the title, wrapped help, revealed solutions and history control", async ({
  page,
}) => {
  const { instant, solutions } = dailyExamples[1];
  await page.clock.setFixedTime(new Date(instant));
  await page.goto("/?daily");
  for (const word of solutions) await submit(page, word);
  const title = helpButton(page);
  await dragText(title, "Astrein");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await title.tap();
  await dragText(
    page.getByText(/Erreiche 80 Punkte/),
    "80 Punkte mit möglichst wenigen Wörtern.",
  );
  await dragText(page.getByText(/Die Lösungen sind/), "WARTENS");
  const history = button(page, "Deine Ergebnisse");
  await dragText(history, "Ergebnisse");
  await expect(
    page.getByRole("dialog", { name: "Deine Ergebnisse" }),
  ).toHaveCount(0);
  await history.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Deine Ergebnisse" }),
  ).toBeVisible();
});

test("select the duration without revealing moves", async ({ page }) => {
  await openSavedFinish(page);
  await button(page, "Wörter vergleichen").tap();
  const duration = button(page, "Spielverlauf, 7 Minuten");
  await dragText(duration, "Min.");
  await expect(duration).toHaveAttribute("aria-expanded", "false");
  await duration.press("Space");
  await expect(duration).toHaveAttribute("aria-expanded", "true");
});
