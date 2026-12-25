import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import {
  cpSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { stageGame } from "../../tools/editions/site.ts";
import { dailyExamples } from "../daily-examples.ts";
import { checkNoindex } from "../indexing.ts";
import { expectedRevision } from "../pages.ts";
import { block, expected } from "../share-example.ts";
import { button, enter, helpButton, openHistory, submit, tile } from "./play-round.ts";

test.skip(
  process.env.ASTREIN_LIVE === "1",
  "Controlled local deployments only",
);
test.use({ hasTouch: true, reducedMotion: "reduce" });

test("a restored client reads a newer result offline and finishes its saved round on the original edition", async ({
  context,
  page,
}, info) => {
  test.slow();
  const newer = info.outputPath("newer");
  const restored = info.outputPath("restored");
  cpSync(process.env.ASTREIN_RESTORE ? ".rehearsal/newer" : "dist", newer, {
    recursive: true,
  });
  cpSync("dist", restored, { recursive: true });

  const index = join(newer, "index.html");
  if (!process.env.ASTREIN_RESTORE) {
    // PRs rehearse the update with a distinct marker on the same client.
    writeFileSync(
      index,
      readFileSync(index, "utf8")
        .replace(expectedRevision(), "newer")
        .replace(
          "</head>",
          '<style>[aria-label="Buchstaben"] { translate: 0 2px; }</style></head>',
        ),
    );
  }
  const first = readFileSync("tests/fixtures/editions/1.json", "utf8");
  stageGame(newer, {
    "activation.json": JSON.stringify({ active: 1 }),
    "editions/1.json": first,
  });
  const { letters, center, solutions } = dailyExamples[1];
  stageGame(restored, {
    "activation.json": JSON.stringify({ active: 2 }),
    "editions/2.json": JSON.stringify({
      edition: 2,
      draw: "fmix32-v1",
      corpus: solutions,
      pool: [{ letters, center }],
    }),
  });
  function files(directory: string) {
    return new Map(
      globSync(
        ["index.html", "assets/*", "*.js", "*.json", "editions/*.json"],
        {
          cwd: directory,
        },
      ).map((file) => [file, join(directory, file)]),
    );
  }
  let live = files(newer);
  await context.route("**/*", (route) => {
    const path =
      new URL(route.request().url()).pathname.slice(1) || "index.html";
    const file = live.get(path);
    return file ? route.fulfill({ path: file }) : route.abort();
  });

  await page.clock.setFixedTime(new Date("2026-03-30T12:00:00Z"));
  await page.goto("/");
  const revision = page.locator('head meta[name="revision"]');
  const current = process.env.ASTREIN_RESTORE
    ? process.env.ASTREIN_DEPLOYED
    : "newer";
  if (!current) throw new Error("Missing deployed revision");
  await expect(revision).toHaveAttribute("content", current);
  for (const { word } of expected.answers) await submit(page, word);
  const completed = await openHistory(page);
  await expect(completed.getByLabel("Fingerabdruck")).toHaveText(block);
  const fingerprint = await completed.getByLabel("Fingerabdruck").innerText();

  await page.clock.setFixedTime(new Date("2026-03-31T12:00:00Z"));
  await page.reload();
  await submit(page, "HAERTER", "H");
  await enter(page, "HAE", "H");
  async function letterOrder() {
    const positions = await Promise.all(
      Array.from("AEHMRST", async (letter) => {
        const box = await tile(page, letter, "H").boundingBox();
        if (!box) throw new Error(`Missing tile ${letter}`);
        return { letter, x: box.x, y: box.y };
      }),
    );
    return positions
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map(({ letter }) => letter);
  }
  const original = await letterOrder();
  await button(page, "Buchstaben mischen").tap();
  const shuffled = await letterOrder();
  expect(shuffled).not.toEqual(original);

  live = files(restored);
  await page.reload();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  live.clear();
  await context.setOffline(true);
  await page.reload();
  await expect(revision).toHaveAttribute("content", expectedRevision());
  await expect(page.getByText("7 / 80")).toBeVisible();
  await expect(page.getByText("HAE", { exact: true })).toBeVisible();
  expect(await letterOrder()).toEqual(shuffled);
  const history = await openHistory(page);
  await expect(history).toContainText("Ausgabe 1");
  const after = await history.getByLabel("Fingerabdruck").innerText();
  expect(after).toEqual(fingerprint);
  const decoded = execFileSync(
    process.execPath,
    [
      "cli/astrein.ts",
      "decode",
      "--date",
      "2026-03-30",
      "--fingerprint",
      after,
    ],
    {
      env: { ...process.env, ASTREIN_EDITIONS: "tests/fixtures/editions" },
      encoding: "utf8",
    },
  );
  expect(JSON.parse(decoded)).toEqual(expected);

  await page.keyboard.press("Escape");
  await button(page, "Schließen").tap();
  await submit(page, "RTET", "H");
  for (const word of dailyExamples[2].solutions.slice(2))
    await submit(page, word, "H");
  await expect(page.getByText("80 / 80")).toBeVisible();
  const finished = await openHistory(page);
  await expect(finished.getByRole("option")).toHaveText([
    "31.03.2026",
    "30.03.2026",
  ]);
  await expect(finished).toContainText("Ausgabe 1");
  await expect(finished.getByLabel("Fingerabdruck")).toHaveText(/^⠁⠂/);
});

test("a failed build leaves the served revision intact and recovery clears a public check failure", async ({
  page,
}, info) => {
  const cwd = info.outputPath("candidate");
  mkdirSync(join(cwd, "web/round"), { recursive: true });
  mkdirSync(join(cwd, "corpus"));
  cpSync("package.json", join(cwd, "package.json"));
  writeFileSync(
    join(cwd, "web/index.html"),
    "<html><head></head><body>Astrein</body></html>",
  );
  writeFileSync(join(cwd, "web/round/offline-worker.ts"), "export {};");
  writeFileSync(join(cwd, "corpus/sources.json"), "{}");
  const snapshot = dailyExamples[1].solutions.join("\n");
  writeFileSync(join(cwd, "corpus/familiarity.txt"), snapshot);
  writeFileSync(
    join(cwd, "corpus/eligibility.json"),
    JSON.stringify({
      minimumCommonPoints: 80,
      minimumVeryCommonShortWords: 0,
      familiaritySha256: hash("sha256", snapshot),
    }),
  );
  writeFileSync(join(cwd, "corpus/additions.txt"), snapshot);

  const good =
    '<head><meta name="revision" content="verified"><meta name="robots" content="noindex"></head>';
  let served = good;
  await page.route("**/", (route) =>
    route.fulfill({ contentType: "text/html", body: served }),
  );
  const revision = page.locator('head meta[name="revision"]');
  async function publicCheck() {
    const response = await page.goto("/");
    if (!response?.ok()) throw new Error("Cannot fetch deployed page");
    checkNoindex(await response.text(), "/");
  }
  function deploy() {
    const build = spawnSync(
      "npm",
      ["run", "build", "--", "--config", resolve("vite.config.ts")],
      { cwd, encoding: "utf8" },
    );
    if (build.status === 0)
      served = readFileSync(join(cwd, "dist/index.html"), "utf8");
    return build;
  }

  await publicCheck();
  await expect(revision).toHaveAttribute("content", "verified");
  const failed = deploy();
  expect(failed.status).toBe(1);
  expect(failed.stderr).toMatch(/generated.json is stale/);
  await publicCheck();
  await expect(revision).toHaveAttribute("content", "verified");

  execFileSync(process.execPath, [resolve("tools/corpus/refresh.ts")], { cwd });
  const retried = deploy();
  expect(retried.status, retried.stderr).toBe(0);
  await expect(publicCheck()).rejects.toThrow("Missing noindex in /");
  await expect(revision).toHaveAttribute("content", /^[a-f0-9]{40}$/);

  served = good;
  await publicCheck();
  await expect(revision).toHaveAttribute("content", "verified");
});
