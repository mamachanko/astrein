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
import { expect, type Locator, test } from "@playwright/test";
import { drawPuzzle } from "../../rules/daily.ts";
import { answerPoints, isIsogram, targetScore } from "../../rules/round.ts";
import { writeManifest } from "../../tools/site.ts";
import { dailyExamples, exampleGame } from "../daily-examples.ts";
import { withEvidence } from "../evidence-fixture.ts";
import { checkNoindex } from "../indexing.ts";
import { expectedRevision } from "../pages.ts";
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
test.use({ hasTouch: true, reducedMotion: "reduce" });

function draw(directory: string, date: string) {
  const { pool, corpus } = JSON.parse(
    readFileSync(join(directory, "game.json"), "utf8"),
  );
  return drawPuzzle({ pool, corpus: new Set<string>(corpus) }, date);
}

function winningRound(directory: string, date: string) {
  const { letters, center, solutions } = draw(directory, date);
  const answers: string[] = [];
  let score = 0;
  for (const word of solutions.toSorted(
    (a, b) => answerPoints(b) - answerPoints(a),
  )) {
    answers.push(word);
    score += answerPoints(word);
    if (score >= targetScore) break;
  }
  return { letters, center, answers, score, solutions };
}

async function checkHistory(dialog: Locator, answers: string[]) {
  const comparison = dialog.getByRole("button", {
    name: /^(Du und Optimum|Wörter) vergleichen$/,
  });
  if (await comparison.isVisible()) {
    await comparison.tap();
    let score = 0;
    await expect(
      dialog.getByRole("list", { name: "Deine Wörter" }).getByRole("listitem"),
    ).toHaveText(
      answers.map((word) => {
        const points = answerPoints(word);
        score += points;
        return new RegExp(`^${word}\\s*\\+${points}\\s*${score}$`);
      }),
      { useInnerText: true },
    );
    return;
  }
  // A deployed client from before comparisons shows a paginated list.
  const reveal = dialog.getByRole("button", { name: "Deine Wörter" });
  if (await reveal.isVisible()) await reveal.tap();
  const rows = dialog.getByRole("listitem");
  const next = dialog.getByRole("button", { name: "Nächste Seite" });
  await expect(rows.first()).toBeVisible();
  const result = await rows.allTextContents();
  while ((await next.isVisible()) && (await next.isEnabled())) {
    await next.tap();
    result.push(...(await rows.allTextContents()));
  }
  expect(result).toEqual(
    answers.map((word) => `${word}+${answerPoints(word)}`),
  );
}

test("a restored client reads a newer result offline and finishes its saved round on the original board", async ({
  context,
  page,
}, info) => {
  test.slow();
  const newer = process.env.ASTREIN_RESTORE
    ? ".rehearsal/newer"
    : info.outputPath("newer");
  if (!process.env.ASTREIN_RESTORE) {
    // PRs only have one artifact. Simulate a later deployment on a private copy.
    cpSync("dist", newer, { recursive: true });
    const index = join(newer, "index.html");
    writeFileSync(
      index,
      readFileSync(index, "utf8").replace(expectedRevision(), "newer"),
    );
    writeFileSync(
      join(newer, "game.json"),
      JSON.stringify(exampleGame(dailyExamples[2])),
    );
    // Name the comparison as builds did before its strip, so that this journey
    // checks the history of a build with each name.
    const named = globSync(join(newer, "assets/*.js")).filter((file) =>
      readFileSync(file, "utf8").includes("Wörter vergleichen"),
    );
    expect(named).toHaveLength(1);
    writeFileSync(
      named[0],
      readFileSync(named[0], "utf8").replace(
        "Wörter vergleichen",
        "Du und Optimum vergleichen",
      ),
    );
    writeManifest(newer);
  }
  function files(directory: string) {
    const manifest = JSON.parse(
      readFileSync(join(directory, "offline.json"), "utf8"),
    );
    return new Map(
      ["offline.json", ...Object.keys(manifest)].map((file) => [
        file,
        join(directory, file),
      ]),
    );
  }
  let live = files(newer);
  await context.route("**/*", (route) => {
    const path =
      new URL(route.request().url()).pathname.slice(1) || "index.html";
    const file = live.get(path);
    return file ? route.fulfill({ path: file }) : route.abort();
  });

  await page.clock.setFixedTime(new Date("2026-04-10T12:00:00Z"));
  await page.goto("/");
  const revision = page.locator('head meta[name="revision"]');
  const current = process.env.ASTREIN_RESTORE
    ? process.env.ASTREIN_DEPLOYED
    : "newer";
  if (!current) throw new Error("Missing deployed revision");
  await expect(revision).toHaveAttribute("content", current);
  const previous = winningRound(newer, "2026-04-10");
  for (const word of previous.answers)
    await submit(page, word, previous.center);
  const completed = await openHistory(page);
  if (!process.env.ASTREIN_RESTORE)
    await expect(
      completed.getByRole("button", { name: "Du und Optimum vergleichen" }),
    ).toBeVisible();
  await checkHistory(completed, previous.answers);

  await page.clock.setFixedTime(new Date("2026-04-11T12:00:00Z"));
  await page.reload();
  const { letters, center, answers, score, solutions } = winningRound(
    newer,
    "2026-04-11",
  );
  const [first, second, ...rest] = answers;
  const draft = second.slice(0, 3);
  await submit(page, first, center);
  await enter(page, draft, center);
  async function letterOrder() {
    const positions = await Promise.all(
      Array.from(letters, async (letter) => {
        const box = await tile(page, letter, center).boundingBox();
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

  live = files("dist");
  await page.reload();
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText("Offline spielbar");
  live.clear();
  await context.setOffline(true);
  await page.reload();
  await expect(revision).toHaveAttribute("content", expectedRevision());
  await expect(page.getByText(`${answerPoints(first)} / 80`)).toBeVisible();
  await expect(page.getByText(draft, { exact: true })).toBeVisible();
  expect(await letterOrder()).toEqual(shuffled);
  const history = await openHistory(page);
  if (!process.env.ASTREIN_RESTORE)
    await expect(
      history.getByRole("button", { name: "Wörter vergleichen", exact: true }),
    ).toBeVisible();
  await checkHistory(history, previous.answers);
  await history.getByRole("button", { name: "Ergebnis teilen" }).tap();
  await expect(
    page.getByRole("img", {
      name: new RegExp(
        `Astrein, 10.04.2026, ${previous.score} Punkte, ${previous.answers.length} Wörter`,
      ),
    }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, "Schließen").tap();
  await submit(page, second.slice(draft.length), center);
  for (const word of rest) await submit(page, word, center);
  await expect(page.getByRole("region", { name: "Du" })).toContainText(
    `${score} Punkte`,
  );
  await helpButton(page).tap();
  await expect(page.getByRole("dialog")).toContainText(
    `Die Lösungen sind ${solutions.join(", ")}.`,
  );
  await button(page, "Deine Ergebnisse").tap();
  const finished = page.getByRole("dialog", { name: "Deine Ergebnisse" });
  await expect(finished.getByRole("option")).toHaveText([
    "11.04.2026",
    "10.04.2026",
  ]);
  await checkHistory(finished, answers);

  const fresh = draw("dist", "2026-04-12");
  await page.clock.setFixedTime(new Date("2026-04-12T12:00:00Z"));
  await page.reload();
  await expect(tile(page, fresh.center, fresh.center)).toBeVisible();
  const word = fresh.solutions.find(isIsogram);
  if (!word) throw new Error("Missing isogram on restored board");
  await submit(page, word, fresh.center);
  await expect(page.getByText("10 / 80")).toBeVisible();
});

test("a failed build leaves the served revision intact and recovery clears a public check failure", async ({
  page,
}, info) => {
  test.skip(
    Boolean(process.env.ASTREIN_RESTORE),
    "Never build during recovery",
  );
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
  const snapshot = dailyExamples[2].solutions.join("\n");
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
  writeFileSync(join(cwd, "corpus/community.txt"), "");
  writeFileSync(join(cwd, "corpus/unwanted.txt"), "");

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
  expect(failed.stderr).toContain("Cannot verify corpus/generated.json.");
  await publicCheck();
  await expect(revision).toHaveAttribute("content", "verified");

  execFileSync(process.execPath, [resolve("tools/corpus/refresh.ts")], { cwd });
  withEvidence(
    {
      cwd,
      write: (file, data) => writeFileSync(join(cwd, "corpus", file), data),
    },
    "HAMSTER\nHAMSTER NN,nom,sing\n",
  ).prepareSelection();
  const retried = deploy();
  expect(retried.status, retried.stderr).toBe(0);
  await expect(publicCheck()).rejects.toThrow("Missing noindex in /");
  await expect(revision).toHaveAttribute("content", /^[a-f0-9]{40}$/);

  served = good;
  await publicCheck();
  await expect(revision).toHaveAttribute("content", "verified");
});
