import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type BrowserContext, type Route } from "@playwright/test";
import { dailyExamples } from "../daily-examples.ts";
import { button, enter, helpButton, openHistory, submit, tile } from "./play-round.ts";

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
  for (const path of Object.keys(original))
    if (path.startsWith("editions/")) delete original[path];
  function deploy(active: number, pending?: number) {
    const plan = pending
      ? { active, pending: { edition: pending, from: "2026-03-31" } }
      : { active };
    files.clear();
    files.set("activation.json", JSON.stringify(plan));
    for (const edition of [active, pending]) {
      if (edition === undefined) continue;
      const { letters, center, solutions } =
        dailyExamples[edition === 1 ? 1 : edition === 2 ? 0 : 2];
      files.set(
        `editions/${edition}.json`,
        JSON.stringify({
          edition,
          notices: "Example",
          draw: "fmix32-v1",
          corpus: solutions,
          pool: [{ letters, center }],
        }),
      );
    }
    const manifest = { ...original };
    for (const [path, bytes] of files)
      manifest[path] = `sha256-${hash("sha256", bytes, "base64")}`;
    files.set("offline.json", JSON.stringify(manifest));
  }
  const state = { deploy, files, online: true, interrupt: false, attempts: 0 };
  await context.route(
    /\/(offline|activation|editions\/\d+)\.json$/,
    async (route) => {
      if (!state.online) return route.abort();
      const path = new URL(route.request().url()).pathname.slice(1);
      const body = files.get(path);
      if (!body) return route.fulfill({ status: 404 });
      if (path.startsWith("editions/") && route.request().serviceWorker()) {
        state.attempts++;
        if (state.interrupt) return route.fulfill({ body: "truncated" });
      }
      return route.fulfill({ contentType: "application/json", body });
    },
  );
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
    server.deploy(0);
    await page.clock.install({ time: new Date("2026-03-30T11:59:00Z") });
    await page.clock.pauseAt(new Date("2026-03-30T12:00:00Z"));
    await page.goto("/");
    await expect(tile(page, "H", "H")).toBeVisible();
    if (state === "erased") {
      await enter(page, "H", "H");
      await button(page, "Letzten Buchstaben löschen").tap();
    } else await enter(page, draft, "H");
    server.deploy(1);
    await page.reload();
    await expect(state === "untouched" ? tile(page, "S") : tile(page, "H", "H")).toBeVisible();
    await expect(page.locator("#draft")).toHaveText(draft);
  });
}

test("returning online on Tuesday picks up Monday's deployment before the first draw", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1);
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await page.close();
  server.deploy(1, 3);
  const reopened = await context.newPage();
  await reopened.clock.setFixedTime(tuesday);
  await reopened.goto("/");
  await expect(tile(reopened, "H", "H")).toBeVisible();
  await helpButton(reopened).tap();
  await expect(reopened.getByRole("dialog")).toContainText(
    "31.03.2026 (Berliner Zeit).",
  );
});

test("retry recovers an evicted edition after its old URL leaves the deployment", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1);
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  await page.evaluate(async () => {
    for (const name of await caches.keys())
      await (await caches.open(name)).delete("/editions/1.json");
  });
  server.deploy(3);
  server.interrupt = true;
  await page.clock.setFixedTime(tuesday);
  await page.reload();
  const retry = button(page, "Erneut versuchen");
  await expect(retry).toBeVisible();
  server.interrupt = false;
  await retry.click();
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("a prefetched edition waits for Berlin midnight even when Tuesday starts offline", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1, 3);
  await page.clock.setFixedTime(monday);
  await page.goto("/?daily");
  await expect(tile(page, "S")).toBeVisible();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  server.online = false;
  await context.setOffline(true);
  await page.clock.setFixedTime(tuesday);
  await page.reload();
  await expect(tile(page, "H", "H")).toBeVisible();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText(
    "31.03.2026 (Berliner Zeit).",
  );
});

test("reconnecting retries a download even while the previous check is failing", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1);
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");

  const pending = Promise.withResolvers<Route>();
  await context.route("**/offline.json", pending.resolve, { times: 1 });
  await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
  const interrupted = await pending.promise;
  const before = server.attempts;
  server.deploy(3);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await interrupted.abort();
  await expect.poll(() => server.attempts).toBeGreaterThan(before);
});

test("after a late deployment and interrupted retry an offline player finishes the original round", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1);
  await page.clock.setFixedTime(monday);
  await page.goto("/");
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  server.online = false;
  await context.setOffline(true);
  await page.clock.setFixedTime(tuesday);
  await page.reload();
  await enter(page, "ERN");
  server.deploy(3);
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
  await expect(page.getByText("80 / 80")).toBeVisible();
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  const old = await openHistory(page);
  await expect(old).toContainText("Ausgabe 1");
  await expect(old.getByRole("listitem").first()).toHaveText("ERNST+5");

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
  await expect(history).toContainText("Ausgabe 3");
  await expect(history.getByRole("listitem").first()).toHaveText("HAERTER+7");
  await history.getByRole("combobox").selectOption("31.03.2026");
  await expect(history).toContainText("Ausgabe 1");
  await expect(history.getByRole("listitem").first()).toHaveText("ERNST+5");
});

test.describe("tile lettering", () => {
  test.use({ serviceWorkers: "block" });
  test("all 26 possible center letters have distinct visible artwork", async ({
    page,
  }) => {
    await page.route("**/activation.json", (route) =>
      route.fulfill({ json: { active: 0 } }),
    );
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let center = "";
    await page.route("**/editions/0.json", (route) => {
      const letters = center + alphabet.replace(center, "").slice(0, 6);
      return route.fulfill({
        json: {
          edition: 0,
          notices: "Example",
          draw: "fmix32-v1",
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
  test.skip(
    !!process.env.ASTREIN_RESTORE,
    "Earlier clients predate loading feedback",
  );
  const server = await deployments(context);
  server.deploy(1);
  await page.clock.setFixedTime(monday);
  const first = Promise.withResolvers<Route>();
  await page.route("**/editions/1.json", first.resolve, { times: 1 });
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
  await page.route("**/editions/1.json", second.resolve, { times: 1 });
  await page.keyboard.press("Enter");
  const retried = await second.promise;
  await expect(loading).toHaveText("Rätsel wird geladen …");
  await retried.fulfill({
    contentType: "application/json",
    body: server.files.get("editions/1.json"),
  });
  await expect(tile(page, "S")).toBeVisible();
  await expect(loading).toBeEmpty();
  await expect(shuffle).toBeEnabled();
  await expect(roswitha).toBeEnabled();
  await expect(button(page, "Wort prüfen")).toBeDisabled();
  await expect(helpButton(page)).toBeEnabled();
  await tile(page, "S").tap();
  await expect(button(page, "Wort prüfen")).toBeEnabled();
});

test("the first download can be retried and an activation crossed while loading is honored", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.deploy(1, 3);
  await page.clock.setFixedTime(monday);
  await page.route("**/editions/1.json", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/");
  const retry = button(page, "Erneut versuchen");
  await expect(retry).toBeVisible();
  await page.route(
    "**/editions/1.json",
    async (route) => {
      await page.clock.setFixedTime(tuesday);
      await route.fulfill({
        contentType: "application/json",
        body: server.files.get("editions/1.json"),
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
  "a missing active digest",
  "a missing pending digest",
  "an invalid activation date",
]) {
  test(`Tuesday offline keeps Monday’s last complete replacement after ${fault}`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    server.deploy(1, 2);
    await page.clock.setFixedTime(monday);
    await page.goto("/");
    await helpButton(page).tap();
    const help = page.getByRole("dialog");
    await expect(help).toContainText("Offline spielbar");
    await expect(help).toContainText("Das rote S");
    server.deploy(1, 3);
    const manifest = JSON.parse(server.files.get("offline.json") ?? "{}");
    if (fault === "an interrupted download") server.interrupt = true;
    if (fault === "a missing active digest") delete manifest["editions/1.json"];
    if (fault === "a missing pending digest")
      delete manifest["editions/3.json"];
    if (fault === "an invalid activation date") {
      const plan = JSON.stringify({
        active: 1,
        pending: { edition: 3, from: "2026-02-31" },
      });
      server.files.set("activation.json", plan);
      manifest["activation.json"] = `sha256-${hash("sha256", plan, "base64")}`;
    }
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
    await expect(help).toContainText("Das rote E");
  });
}
