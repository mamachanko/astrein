import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  type BrowserContext,
  expect,
  type Page,
  type Route,
  test,
} from "@playwright/test";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import {
  button,
  denyWrites,
  dragText,
  enter,
  helpButton,
  link,
  openHistory,
  submit,
  switchApp,
  tile,
} from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce" });

const monday = new Date("2026-03-30T12:00:00Z");
const tuesday = new Date("2026-03-30T22:05:00Z");
const notice = "Neue Version da! · Neu laden";
const sharedNotice = "Neue Version da! Neu laden?";
const digest = (body: string) => `sha256-${hash("sha256", body, "base64")}`;

// Replace the page, game data, worker and manifest, as a deployment does.
async function deployments(context: BrowserContext) {
  const files = new Map<string, string>();
  const state = {
    slow: {} as Record<string, number>,
    manifestsLeft: Number.POSITIVE_INFINITY,
    // Runs at the start of the next deployed worker.
    workerPrelude: "",
    deploy(version: string, center: "H" | "S" = "S") {
      const page = readFileSync("dist/index.html", "utf8").replace(
        /(name="revision" content=")[^"]*/,
        `$1${version}`,
      );
      const game = JSON.stringify(
        exampleGame(dailyExamples[center === "H" ? 2 : 1]),
      );
      const worker =
        state.workerPrelude + readFileSync("dist/offline-worker.js", "utf8");
      files.set("index.html", page);
      files.set("game.json", game);
      files.set("offline-worker.js", worker);
      files.set(
        "offline.json",
        JSON.stringify({
          ...JSON.parse(readFileSync("dist/offline.json", "utf8")),
          "index.html": digest(page),
          "game.json": digest(game),
          "offline-worker.js": digest(worker),
        }),
      );
    },
  };
  await context.route(
    (url) =>
      [
        "/",
        "/index.html",
        "/game.json",
        "/offline.json",
        "/offline-worker.js",
      ].includes(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      const path = pathname.slice(1) || "index.html";
      if (path === "offline.json" && state.manifestsLeft-- <= 0) return;
      const delay = state.slow[path];
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      await route
        .fulfill({
          contentType: {
            html: "text/html",
            js: "text/javascript",
            json: "application/json",
          }[path.split(".")[1]],
          body: files.get(path),
        })
        .catch(() => {});
    },
  );
  state.deploy("one");
  return state;
}

const revision = (page: Page) =>
  page.locator('meta[name="revision"]').getAttribute("content");

async function openOffline(page: Page) {
  await page.goto("/");
  await expect(page.locator("#offline")).toContainText("Offline spielbar");
}

async function comeBack(page: Page) {
  await switchApp(page, "hidden");
  await switchApp(page, "visible");
}

const reconnect = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("online")));

// The page repeats its offline hint once it has looked for a new version.
async function checkedAfter(page: Page, action: () => Promise<unknown>) {
  const hint = page.locator("#offline");
  await hint.evaluate((node) => {
    node.textContent = "";
  });
  await action();
  await expect(hint).toContainText("Offline spielbar");
}

function countLoads(page: Page) {
  const loads = { count: 0 };
  page.on("load", () => loads.count++);
  return loads;
}

test("opening the game after a deployment shows the new version by itself", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  for (const next of ["two", "one", "two"]) {
    server.deploy(next);
    const loads = countLoads(page);
    await page.reload();
    await expect.poll(() => revision(page)).toBe(next);
    await expect(tile(page, "S")).toBeVisible();
    await expect(button(page, notice)).toBeHidden();
    expect(loads.count).toBeLessThanOrEqual(2);
  }
});

test("a server that keeps changing its answer refreshes the opening page once", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  // An update reads the manifest twice. Change only between whole updates.
  let requests = 0;
  await context.route("**/offline.json", (route) => {
    if (requests++ % 2 === 0) server.deploy(`flip-${requests}`);
    return route.fallback();
  });
  const loads = countLoads(page);
  await page.reload();
  await expect(tile(page, "S")).toBeVisible();
  await expect(button(page, notice)).toBeVisible();
  expect(loads.count).toBeLessThanOrEqual(2);
});

for (const visit of ["first", "later"]) {
  test(`Roswitha offers a new version during a round without interrupting it (${visit} visit)`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    await page.clock.setFixedTime(monday);
    await openOffline(page);
    if (visit === "later") await page.reload();
    await submit(page, "ERNST");
    await enter(page, "WAR");
    server.deploy("two", "H");
    const loads = countLoads(page);
    await comeBack(page);
    const offer = button(page, notice);
    await expect(offer).toBeInViewport({ ratio: 1 });
    expect(loads.count).toBe(0);

    await enter(page, "T");
    await expect(offer).toBeHidden();
    await comeBack(page);
    await offer.tap();
    await expect.poll(() => revision(page)).toBe("two");
    await expect(page.locator("#draft")).toHaveText("WART");
    await expect(page.getByText("5 / 80")).toBeVisible();
    await expect(tile(page, "S")).toBeVisible();
    await expect(offer).toBeHidden();
  });
}

test("the offer leaves an open dialog alone and gives the title back", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: monday });
  await openOffline(page);
  await helpButton(page).tap();
  server.deploy("two");
  await comeBack(page);
  const offer = page.getByText("Neue Version da!");
  await expect(offer).toBeVisible();
  const help = page.getByRole("dialog", { name: "So geht’s" });
  await expect(help).toBeVisible();
  await help.getByRole("button", { name: "Schließen" }).tap();
  await expect(button(page, notice)).toBeFocused();
  await page.clock.runFor(10000);
  await expect(offer).toBeHidden();
  await expect(button(page, "Roswitha anstupsen")).toBeFocused();
  await expect(helpButton(page)).toBeVisible();
  expect(await revision(page)).toBe("one");
});

test("selecting a reload offer keeps it available until a deliberate tap", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: monday });
  await openOffline(page);
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await dragText(offer, "Version");
  await dragText(offer, "Version");
  await page.clock.runFor(11000);
  await expect(offer).toBeVisible();
  expect(await revision(page)).toBe("one");
  await offer.tap();
  await expect.poll(() => revision(page)).toBe("two");
});

test("clearing a selection gives the offer ten more seconds", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: monday });
  await page.clock.pauseAt(new Date(monday.getTime() + 1000));
  await openOffline(page);
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await dragText(offer, "Version");
  await page.clock.runFor(11000);
  await page.getByText("0 / 80").click();
  await page.clock.runFor(9999);
  await expect(offer).toBeVisible();
  await page.clock.runFor(1);
  await expect(offer).toBeHidden();
  expect(await revision(page)).toBe("one");
});

test("a selected offer still expires at the last minute of the puzzle date", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: new Date("2026-03-30T21:58:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T21:58:40Z"));
  await openOffline(page);
  await submit(page, "ERNST");
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await dragText(offer, "Version");
  await page.clock.runFor(19999);
  await expect(offer).toBeVisible();
  await page.clock.runFor(1);
  await expect(offer).toBeHidden();
  await expect(helpButton(page)).toBeVisible();
  await expect(page.getByText("5 / 80")).toBeVisible();
  expect(await revision(page)).toBe("one");
});

test("a dismissed offer stays away until the player returns again", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await expect(offer).toBeVisible();
  await enter(page, "E");
  await expect(offer).toBeHidden();
  // A browser can report the same return twice.
  await checkedAfter(page, () =>
    page.evaluate(() => window.dispatchEvent(new FocusEvent("focus"))),
  );
  await expect(offer).toBeHidden();
  await checkedAfter(page, () => reconnect(page));
  await expect(offer).toBeHidden();
  await comeBack(page);
  await expect(offer).toBeVisible();
  await enter(page, "R");
  await expect(offer).toBeHidden();
  server.deploy("three");
  await reconnect(page);
  await expect(offer).toBeVisible();
});

test("a first visit offers a version only once its download is complete", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two", "H");
  await context.route("**/game.json", (route) => route.abort(), { times: 1 });
  await checkedAfter(page, () => comeBack(page));
  await expect(button(page, notice)).toBeHidden();
  await comeBack(page);
  await expect(button(page, notice)).toBeVisible();
});

test("no offer can cost yesterday's unfinished round", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: new Date("2026-03-30T21:58:00Z") });
  await page.clock.pauseAt(new Date("2026-03-30T21:58:50Z"));
  await openOffline(page);
  await submit(page, "ERNST");
  server.deploy("two");
  const offer = button(page, notice);
  await comeBack(page);
  await expect(offer).toBeVisible();
  await page.clock.setSystemTime(tuesday);
  await offer.tap();
  await expect(offer).toBeHidden();
  // The last minute before midnight is too late as well.
  await page.clock.setSystemTime(new Date("2026-03-30T21:59:30Z"));
  await checkedAfter(page, () => comeBack(page));
  await expect(offer).toBeHidden();
  server.deploy("three");
  await page.clock.setSystemTime(tuesday);
  await checkedAfter(page, () => reconnect(page));
  await expect(offer).toBeHidden();
  await expect(page.getByText("5 / 80")).toBeVisible();
  expect(await revision(page)).toBe("one");
});

test("a tap just before midnight keeps the round on a dead connection", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.install({ time: new Date("2026-03-30T21:58:00Z") });
  await openOffline(page);
  await submit(page, "ERNST");
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await expect(offer).toBeVisible();
  server.manifestsLeft = 0;
  await page.clock.setSystemTime(new Date("2026-03-30T21:59:58.500Z"));
  await offer.tap();
  await page.clock.runFor(120000);
  // The way to Tuesday's puzzle appears only beside Monday's round.
  await expect(button(page, "Heutiges Rätsel öffnen")).toBeVisible();
  await expect(page.getByText("5 / 80")).toBeVisible();
});

test("no offer can cost a round that this browser cannot save", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await page.addInitScript(denyWrites, "astrein.daily");
  await openOffline(page);
  await submit(page, "ERNST");
  await expect(page.getByRole("alert")).toContainText("nicht gespeichert");
  server.deploy("two");
  await checkedAfter(page, () => comeBack(page));
  await expect(button(page, notice)).toBeHidden();
  await expect(page.getByText("5 / 80")).toBeVisible();
});

test("a finished round and its history survive accepting the offer", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  for (const word of dailyExamples[1].solutions) await submit(page, word);
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  server.deploy("two");
  await comeBack(page);
  await button(page, notice).tap();
  await expect.poll(() => revision(page)).toBe("two");
  await expect(button(page, "Ergebnis teilen")).toBeVisible();
  await expect(await openHistory(page)).toContainText("80 Punkte");
});

for (const file of ["game.json", "offline.json", "index.html"]) {
  test(`a slow download finishes while the player already has a board (${file})`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    await page.clock.setFixedTime(monday);
    await openOffline(page);
    server.deploy("two", "H");
    server.slow[file] = 3500;
    const opened = Date.now();
    await page.reload();
    await expect(tile(page, "S")).toBeVisible();
    expect(Date.now() - opened).toBeLessThan(4000);
    expect(await revision(page)).toBe("one");
    await expect(button(page, notice)).toBeVisible({ timeout: 15000 });
    await button(page, notice).tap();
    await expect.poll(() => revision(page)).toBe("two");
    await expect(tile(page, "H", "H")).toBeVisible();
  });
}

test("a browser without AbortSignal.any saves the game and receives updates", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  server.workerPrelude = "delete AbortSignal.any;";
  server.deploy("one");
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two");
  await page.reload();
  await expect.poll(() => revision(page)).toBe("two");
});

test("reconnecting replaces a stalled download", async ({ context, page }) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two", "H");
  const stalled = Promise.withResolvers<Route>();
  await context.route("**/game.json", stalled.resolve, { times: 1 });
  await comeBack(page);
  await stalled.promise;
  await reconnect(page);
  await expect(button(page, notice)).toBeVisible();
});

test("returning again leaves a slow download running", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two", "H");
  const downloads: Route[] = [];
  await context.route("**/game.json", (route) => void downloads.push(route));
  await comeBack(page);
  await expect.poll(() => downloads.length).toBe(1);
  await comeBack(page);
  // Any replacement would wait for an answer that never comes.
  await downloads[0].fallback();
  await expect(button(page, notice)).toBeVisible();
});

test("a first visit still hears about versions after another tab brings in a new worker", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  server.deploy("two");
  const other = await context.newPage();
  await other.clock.setFixedTime(monday);
  await openOffline(other);
  // Playwright cannot replace the script in an update check. Another URL
  // brings in a new worker the same way.
  await other.evaluate(() =>
    navigator.serviceWorker.register("./offline-worker.js?changed", {
      type: "module",
    }),
  );
  await other.close();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { active } = await navigator.serviceWorker.ready;
        return active?.scriptURL;
      }),
    )
    .toContain("changed");
  await checkedAfter(page, () => comeBack(page));
  await expect(button(page, notice)).toBeVisible();
});

test("a connection that dies after the update does not hold up the refreshed page", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  await submit(page, "ERNST");
  server.deploy("two");
  // The first update reads the manifest twice. Later checks never finish.
  server.manifestsLeft = 2;
  const opened = Date.now();
  await page.reload();
  await expect.poll(() => revision(page)).toBe("two");
  await expect(tile(page, "S")).toBeVisible();
  expect(Date.now() - opened).toBeLessThan(2500);
});

test("accepting the offer on a dead connection opens the board promptly", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  await submit(page, "ERNST");
  server.deploy("two");
  await comeBack(page);
  const offer = button(page, notice);
  await expect(offer).toBeVisible();
  server.manifestsLeft = 0;
  const accepted = Date.now();
  await offer.tap();
  await expect.poll(() => revision(page)).toBe("two");
  await expect(page.getByText("5 / 80")).toBeVisible();
  expect(Date.now() - accepted).toBeLessThan(2500);
});

test("without session storage an opening still waits for the update and leaves the reload to the player", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await openOffline(page);
  server.deploy("two", "H");
  const loads = countLoads(page);
  await page.reload();
  await expect(tile(page, "H", "H")).toBeVisible();
  await expect(button(page, notice)).toBeVisible();
  expect(await revision(page)).toBe("one");
  expect(loads.count).toBe(1);
  await button(page, notice).tap();
  await expect.poll(() => revision(page)).toBe("two");
  await expect(tile(page, "H", "H")).toBeVisible();
});

test("a shared result offers the new version to someone who already plays", async ({
  context,
  page,
}) => {
  const server = await deployments(context);
  await page.clock.setFixedTime(monday);
  await openOffline(page);
  const result = {
    v: 1,
    date: "2026-03-30",
    letters: "AENRSTW",
    center: "S",
    answers: dailyExamples[1].solutions,
    details: null,
  };
  await page.goto(link(result));
  await expect(page.getByText("30.03.2026")).toBeVisible();
  await expect(button(page, sharedNotice)).toBeHidden();
  server.deploy("two");
  await page.reload();
  await button(page, sharedNotice).tap();
  await expect.poll(() => revision(page)).toBe("two");
  await expect(page.getByText("30.03.2026")).toBeVisible();
  await expect(button(page, sharedNotice)).toBeHidden();
});

for (const [width, height, size] of [
  [320, 568, 100],
  [320, 568, 200],
  [390, 844, 100],
  [844, 390, 100],
  [844, 390, 200],
  [568, 320, 200],
  [1280, 800, 100],
]) {
  test(`the offer shows its icon beside the words at ${width} × ${height} and ${size}% text`, async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(monday);
    await openOffline(page);
    await page.addStyleTag({ content: `:root {font-size: ${size}%}` });
    const icon = page.locator("#reply .reload-icon");
    await button(page, "Roswitha anstupsen").tap();
    await expect(page.getByRole("button", { name: /Na, du/ })).toBeVisible();
    await expect(icon).toBeHidden();
    server.deploy("two");
    await comeBack(page);
    const offer = button(page, notice);
    await expect(offer).toBeInViewport({ ratio: 1 });
    await expect(icon).toBeVisible();
    const boxes = await offer.evaluate((node) => {
      const range = document.createRange();
      const words = node.querySelector("span");
      const reload = node.querySelector(".reload-icon");
      const end = node.querySelector("rect");
      if (!words || !reload || !end) throw new Error("Incomplete offer");
      range.selectNodeContents(words);
      return {
        bubble: node.getBoundingClientRect().toJSON(),
        words: range.getBoundingClientRect().toJSON(),
        icon: reload.getBoundingClientRect().toJSON(),
        end: end.getBoundingClientRect().toJSON(),
      };
    });
    expect(boxes.icon.left).toBeGreaterThan(boxes.bubble.left);
    expect(boxes.icon.right).toBeLessThan(boxes.end.right);
    expect(boxes.words.left).toBeGreaterThan(boxes.end.right);
    expect(boxes.words.right).toBeLessThan(boxes.bubble.right);
    for (const inner of [boxes.words, boxes.icon]) {
      expect(inner.top).toBeGreaterThanOrEqual(boxes.bubble.top);
      expect(inner.bottom).toBeLessThanOrEqual(boxes.bubble.bottom);
    }
  });
}

test.describe("with movement", () => {
  test.use({ reducedMotion: "no-preference" });
  test("focus moves from the title to the offer and then to Roswitha", async ({
    context,
    page,
  }) => {
    const server = await deployments(context);
    await page.clock.install({ time: monday });
    await openOffline(page);
    await helpButton(page).focus();
    server.deploy("two");
    await comeBack(page);
    await expect(button(page, notice)).toBeFocused();
    await page.clock.runFor(10000);
    await expect(button(page, "Roswitha anstupsen")).toBeFocused();
  });
});
