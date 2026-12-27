import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  expect,
  test,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import {
  button,
  enter,
  helpButton,
  openHistory,
  submit,
  tile,
} from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({
  hasTouch: true,
  reducedMotion: "reduce",
  timezoneId: "America/Los_Angeles",
});

const monday = new Date("2026-03-30T21:59:59Z");
const tuesday = new Date("2026-03-30T22:00:00Z");
const wednesday = new Date("2026-03-31T22:00:00Z");

async function deployments(context: BrowserContext) {
  const files = new Map<string, string>();
  const original = JSON.parse(readFileSync("dist/offline.json", "utf8"));
  function deploy(center: "H" | "S") {
    const data = exampleGame(dailyExamples[center === "H" ? 2 : 1]);
    const game = JSON.stringify(data);
    files.set("game.json", game);
    const manifest = {
      ...original,
      "game.json": `sha256-${hash("sha256", game, "base64")}`,
    };
    files.set("offline.json", JSON.stringify(manifest));
  }
  const state = { deploy, files, online: true, interrupt: false, attempts: 0 };
  await context.route(/\/(offline|game)\.json$/, async (route) => {
    if (!state.online) return route.abort();
    const path = new URL(route.request().url()).pathname.slice(1);
    const body = files.get(path);
    if (!body) return route.fulfill({ status: 404 });
    if (path === "game.json" && route.request().serviceWorker()) {
      state.attempts++;
      if (state.interrupt) return route.fulfill({ body: "truncated" });
    }
    return route.fulfill({ contentType: "application/json", body });
  });
  return state;
}

for (const [state, draft] of [
  ["untouched", ""],
  ["started", "HAM"],
  ["erased", ""],
]) {
  test(`an update draws a new puzzle only for an untouched board (${state})`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    server.deploy("H");
    await page.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
    await page.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
    await page.goto("/");
    await expect(tile(page, "H", "H")).toBeVisible();
    if (state === "erased") {
      await enter(page, "H", "H");
      await button(page, "Letzten Buchstaben löschen").tap();
    } else await enter(page, draft, "H");
    server.deploy("S");
    await page.reload();
    await expect(
      state === "untouched" ? tile(page, "S") : tile(page, "H", "H"),
    ).toBeVisible();
    await expect(page.locator("#draft")).toHaveText(draft);
  });
}

test("returning online on Tuesday picks up Monday's deployment before the first draw", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await page.close();
  server.deploy("H");
  const reopened = await context.newPage();
  await reopened.clock.setFixedTime(tuesday);
  await reopened.goto("/");
  await expect(tile(reopened, "H", "H")).toBeVisible();
  await helpButton(reopened).tap();
  await expect(reopened.getByRole("dialog")).toContainText(
    "31.03.2026 (Berliner Zeit).",
  );
  await reopened.getByText("Quellen der Wortliste", { exact: true }).tap();
  await expect(reopened.getByRole("link", { name: "Liste H" })).toHaveAttribute(
    "href",
    "https://example.org/H",
  );
  await expect(reopened.getByText(/Lizenz H/)).toBeVisible();
  await reopened.getByRole("link", { name: /Alle Hinweise/ }).tap();
  await expect(reopened.getByText("Hinweise H")).toBeVisible();
});

test("a stalled transfer leaves the cached game playable and the next update can finish", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");

  server.deploy("H");
  const pending = Promise.withResolvers<Route>();
  await context.route("**/game.json", pending.resolve, { times: 1 });
  await page.reload({ waitUntil: "commit" });
  await pending.promise;
  await expect(tile(page, "S")).toBeVisible({ timeout: 7000 });
  await page.reload();
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("retry recovers evicted game data after a broken update", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await page.evaluate(async () => {
    for (const name of await caches.keys())
      await (await caches.open(name)).delete("/game.json");
  });
  server.deploy("H");
  server.interrupt = true;
  await page.clock.setFixedTime(tuesday);
  await page.reload();
  const retry = button(page, "Erneut versuchen");
  await expect(retry).toBeVisible();
  server.interrupt = false;
  await retry.click();
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("reconnecting retries a download even while the previous check is failing", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");

  const pending = Promise.withResolvers<Route>();
  await context.route("**/offline.json", pending.resolve, { times: 1 });
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  const interrupted = await pending.promise;
  const before = server.attempts;
  server.deploy("H");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await interrupted.abort();
  await expect.poll(() => server.attempts).toBeGreaterThan(before);
});

test("after a late deployment and interrupted retry an offline player finishes the original round", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  server.online = false;
  await context.setOffline(true);
  await page.clock.setFixedTime(tuesday);
  await page.reload();
  await enter(page, "ERN");
  server.deploy("H");
  server.interrupt = true;
  const before = server.attempts;
  server.online = true;
  await context.setOffline(false);
  await expect.poll(() => server.attempts).toBeGreaterThan(before);
  server.online = false;
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("ERN", { exact: true })).toBeVisible();
  server.interrupt = false;
  server.online = true;
  const failed = server.attempts;
  await context.setOffline(false);
  await expect.poll(() => server.attempts).toBeGreaterThan(failed);
  await submit(page, "ST");
  await expect(page.getByText("5 / 80")).toBeVisible();
  await page.reload();
  await expect(page.getByText("5 / 80")).toBeVisible();
  for (const word of dailyExamples[1].solutions.slice(1))
    await submit(page, word);
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    "80 Punkte",
  );
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  const old = await openHistory(page);
  await old.getByRole("button", { name: "Du und Optimum vergleichen" }).tap();
  await expect(old.getByRole("listitem").first()).toHaveText("ERNST+55");

  server.online = false;
  await context.setOffline(true);
  await page.clock.setFixedTime(wednesday);
  await page.reload();
  await expect(tile(page, "H", "H")).toBeVisible();
  for (const word of dailyExamples[2].solutions) await submit(page, word, "H");
  const history = await openHistory(page);
  await expect(
    history.getByRole("button", { name: "Ergebnis teilen" }),
  ).toBeVisible();
  await history
    .getByRole("button", { name: "Du und Optimum vergleichen" })
    .tap();
  await expect(history.getByRole("listitem").first()).toHaveText("HAERTER+77");
  await history.getByRole("combobox").selectOption("31.03.2026");
  await expect(
    history.getByRole("list", { name: "Deine Wörter" }),
  ).toBeHidden();
  await history
    .getByRole("button", { name: "Du und Optimum vergleichen" })
    .tap();
  await expect(
    history
      .getByRole("list", { name: "Optimale Lösung" })
      .getByRole("listitem")
      .first(),
  ).toHaveText("WARTENS+1010");
  await expect(history.getByRole("listitem").first()).toHaveText("ERNST+55");
});

test.describe("tile lettering", () => {
  test.use({ serviceWorkers: "block" });
  test("all 26 possible center letters have distinct visible artwork", async ({
    page,
  }) => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let center = "";
    await page.route("**/game.json", (route) => {
      const letters = center + alphabet.replace(center, "").slice(0, 6);
      return route.fulfill({
        json: {
          sources: {},
          notices: "Example",
          corpus: [letters, center.repeat(70)],
          pool: [{ letters, center }],
        },
      });
    });
    await page.addInitScript(() => localStorage.clear());
    const pictures = new Map<string, string>();
    for (center of alphabet) {
      await page.goto("/");
      const picture = (await tile(page, center, center).screenshot()).toString(
        "base64",
      );
      expect(
        pictures.get(picture),
        `Duplicate lettering for ${center}`,
      ).toBeUndefined();
      pictures.set(picture, center);
    }
  });
});

test("a slow daily puzzle announces loading and supports keyboard retry", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("S");
  await page.clock.setFixedTime(monday);
  const first = Promise.withResolvers<Route>();
  await page.route("**/game.json", first.resolve, { times: 1 });
  await page.goto("/", { waitUntil: "commit" });
  const request = await first.promise;
  const loading = page.getByLabel("Eingabe").getByRole("status");
  const shuffle = button(page, "Buchstaben mischen");
  const roswitha = button(page, "Roswitha anstupsen");
  await expect(loading).toHaveText("Rätsel wird geladen …");
  await expect(loading).toBeInViewport();
  await expect(shuffle).toBeDisabled();
  await expect(roswitha).toBeDisabled();
  await expect(helpButton(page)).toBeDisabled();

  await request.abort();
  const retry = button(page, "Erneut versuchen");
  await expect(retry).toBeFocused();
  await expect(page.getByText("Rätsel wird geladen …")).toHaveCount(0);

  const second = Promise.withResolvers<Route>();
  await page.route("**/game.json", second.resolve, { times: 1 });
  await page.keyboard.press("Enter");
  const retried = await second.promise;
  await expect(loading).toHaveText("Rätsel wird geladen …");
  await retried.fulfill({
    contentType: "application/json",
    body: server.files.get("game.json"),
  });
  await expect(tile(page, "S")).toBeVisible();
  await expect(loading).toBeEmpty();
  await expect(shuffle).toBeEnabled();
  await expect(roswitha).toBeEnabled();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(helpButton(page)).toBeEnabled();
  await enter(page, "STER");
  await expect(button(page, "Wort prüfen")).toBeEnabled();
});

test("a retry crossing Berlin midnight draws for the new day", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy("H");
  await page.clock.setFixedTime(monday);
  await page.route("**/game.json", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/");
  const retry = button(page, "Erneut versuchen");
  await expect(retry).toBeVisible();
  await page.route(
    "**/game.json",
    async (route) => {
      await page.clock.setFixedTime(tuesday);
      await route.fulfill({
        contentType: "application/json",
        body: server.files.get("game.json"),
      });
    },
    { times: 1 },
  );
  await retry.click();
  await expect(tile(page, "H", "H")).toBeVisible();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText(
    "31.03.2026 (Berliner Zeit).",
  );
});

for (const fault of [
  "an interrupted download",
  "missing data",
  "an omitted data digest",
  "an omitted asset",
  "an omitted worker",
  "a malformed digest",
  "a mismatched digest",
]) {
  test(`Tuesday offline keeps Monday’s last complete game after ${fault}`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    server.deploy("S");
    await page.clock.setFixedTime(monday);
    await page.goto("/");
    await helpButton(page).tap();
    const help = page.getByRole("dialog");
    await expect(help).toContainText("Offline spielbar");
    await expect(help).toContainText("Das rote S");
    server.deploy("H");
    const manifest = JSON.parse(server.files.get("offline.json") ?? "{}");
    const asset = Object.keys(manifest).find((path) =>
      path.startsWith("assets/"),
    );
    if (!asset) throw new Error("Missing built asset");
    if (fault === "an interrupted download") server.interrupt = true;
    if (fault === "missing data") server.files.delete("game.json");
    if (fault === "an omitted data digest") delete manifest["game.json"];
    if (fault === "an omitted asset") delete manifest[asset];
    if (fault === "an omitted worker") delete manifest["offline-worker.js"];
    if (fault === "a malformed digest") manifest[asset] = "invalid";
    if (fault === "a mismatched digest")
      manifest[asset] = manifest["index.html"];
    server.files.set("offline.json", JSON.stringify(manifest));
    await page.reload();
    await helpButton(page).tap();
    await expect(help).toContainText("Offline spielbar");
    await expect(help).toContainText("Das rote S");
    server.online = false;
    await context.setOffline(true);
    await page.clock.setFixedTime(tuesday);
    await page.reload();
    await helpButton(page).tap();
    await expect(help).toContainText("31.03.2026 (Berliner Zeit).");
    await expect(help).toContainText("Das rote S");
  });
}
