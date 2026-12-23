import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { fingerprintExample } from "../fingerprint-example.ts";

const editions = resolve("tests/fixtures/editions");
const fixture = JSON.parse(readFileSync(join(editions, "1.json"), "utf8"));

function localEdition(t: TestContext, edition: number) {
  const home = mkdtempSync(join(tmpdir(), "astrein-decode-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const directory = join(home, ".astrein", "editions");
  mkdirSync(directory, { recursive: true });
  const put = (data: unknown) =>
    writeFileSync(join(directory, `${edition}.json`), JSON.stringify(data));
  return { put, env: { HOME: home, ASTREIN_EDITIONS: undefined } };
}

function decode(args: string[], input = "", env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(
    process.execPath,
    ["cli/astrein.ts", "decode", ...args],
    {
      env: { ...process.env, ASTREIN_EDITIONS: editions, ...env },
      encoding: "utf8",
      input,
    },
  );
  assert.equal(result.stderr, "");
  const output = JSON.parse(result.stdout);
  assert.equal(result.stdout, `${JSON.stringify(output, null, 2)}\n`);
  return { status: result.status, output };
}

// Fixed fingerprints from the independent Python encoder in
// research/decoder/exercise.py at 3b23dbff. See tests/daily-examples.ts
// for the boards and solution lists for these dates.
const block = "⠁⠂⠁⠁⠁⠁⠁\n⠁⠁⠁⠁⠁⠁⠁\n⠁⠁⠁⡉⠉⣶⡿";
const expected = {
  puzzleDate: "2026-03-30",
  edition: 1,
  letters: "AENRSTW",
  center: "S",
  score: 80,
  wordCount: 12,
  isogramCount: 1,
  answers: [
    { word: "WASSER", points: 6, isogram: false },
    { word: "STERNWARTE", points: 10, isogram: false },
    { word: "STRASSEN", points: 8, isogram: false },
    { word: "TASSEN", points: 6, isogram: false },
    { word: "WESEN", points: 5, isogram: false },
    { word: "WESTEN", points: 6, isogram: false },
    { word: "STERNE", points: 6, isogram: false },
    { word: "TASTEN", points: 6, isogram: false },
    { word: "NESTER", points: 6, isogram: false },
    { word: "TESTEN", points: 6, isogram: false },
    { word: "ERNST", points: 5, isogram: false },
    { word: "WARTENS", points: 10, isogram: true },
  ],
  warnings: [],
};

test("decode --date and --fingerprint recover the original result in discovery order", () => {
  assert.deepEqual(decode(["--date", "2026-03-30", "--fingerprint", block]), {
    status: 0,
    output: expected,
  });
});

test("the copied share on stdin gives the same JSON as the explicit flags", () => {
  const share = `https://astrein.maxbrauer.com
30.03.2026
80P · 12W · 1I
🐾

${block}`;
  assert.deepEqual(decode([], share), { status: 0, output: expected });
});

test("reflow and reordered fields preserve the calculated result, even if all displayed totals disagree", () => {
  const reflow = [...block.replaceAll("\n", "")].join(" \r\n\t");
  const share = `${reflow} 👋 0I / 11 W / 81P Heute am 30.03.2026!`;
  assert.deepEqual(decode([], share), {
    status: 0,
    output: {
      ...expected,
      warnings: [
        { field: "score", displayed: 81, calculated: 80 },
        { field: "wordCount", displayed: 11, calculated: 12 },
        { field: "isogramCount", displayed: 0, calculated: 1 },
      ],
    },
  });
});

test("warnings keep the exact digits of totals too large for safe integers", () => {
  const score = "9999999999999999999";
  const count = "9".repeat(310);
  const share = `30.03.2026\n${score}P · ${count}W · 9007199254740991I\n${block}`;
  assert.deepEqual(decode([], share), {
    status: 0,
    output: {
      ...expected,
      warnings: [
        { field: "score", displayed: score, calculated: 80 },
        { field: "wordCount", displayed: count, calculated: 12 },
        {
          field: "isogramCount",
          displayed: Number.MAX_SAFE_INTEGER,
          calculated: 1,
        },
      ],
    },
  });
});

test("compare German labels only when each total is unambiguous", () => {
  const share = `30.03.2026 · 85 Punkte, 83P · 10 Wörter · 2 Isogramme\n${block}`;
  assert.deepEqual(decode([], share), {
    status: 0,
    output: {
      ...expected,
      warnings: [
        { field: "wordCount", displayed: 10, calculated: 12 },
        { field: "isogramCount", displayed: 2, calculated: 1 },
      ],
    },
  });
});

test("automatic input requires one date outside one fingerprint", () => {
  for (const message of [
    "",
    block,
    "30.03.2026",
    `2026-03-29 30.03.2026 ${block}`,
    `30.03.2026 ${block} and ${block}`,
    `${block.slice(0, 7)}30.03.2026${block.slice(7)}`,
  ]) {
    assert.deepEqual(decode([], message), {
      status: 1,
      output: { error: "Expected one date and one fingerprint" },
    });
  }
});

test("flags must be supplied together exactly once, in either order", () => {
  const date = ["--date", "2026-03-30"];
  const fingerprint = ["--fingerprint", block];
  for (const args of [
    date,
    [...date, ...date],
    [...date, ...fingerprint, "--other"],
  ]) {
    assert.deepEqual(decode(args), {
      status: 1,
      output: {
        error: "Usage: astrein decode [--date YYYY-MM-DD --fingerprint BLOCK]",
      },
    });
  }
  assert.deepEqual(decode([...fingerprint, ...date]), {
    status: 0,
    output: expected,
  });
});

test("identify the alphabet before looking up an edition and never substitute local data", () => {
  const unknown = `⠂⠁${block.slice(2)}`;
  assert.deepEqual(decode([], `30.03.2026 ${unknown}`), {
    status: 1,
    output: { error: "Edition unavailable", edition: 255 },
  });
  assert.deepEqual(decode([], `30.03.2026 ${unknown.slice(0, -1)}\u2800`), {
    status: 1,
    output: { error: "Invalid fingerprint" },
  });
});

test("the default local directory recovers all 80 answers from the highest edition", (t) => {
  const { letters, center, corpus, edition, block, words } = fingerprintExample;
  const local = localEdition(t, edition);
  local.put({
    ...fixture,
    edition,
    corpus,
    pool: [...letters].map((center) => ({ letters, center })),
  });
  const answers = words.map((word) => ({
    word,
    points: 1,
    isogram: false,
  }));
  assert.deepEqual(decode([], `2026-12-03 ${block}`, local.env), {
    status: 0,
    output: {
      puzzleDate: "2026-12-03",
      edition,
      letters,
      center,
      score: 80,
      wordCount: 80,
      isogramCount: 0,
      answers,
      warnings: [],
    },
  });
});

test("reject damaged or mislabelled local data without leaking file contents", (t) => {
  const local = localEdition(t, 1);
  for (const data of [
    { ...fixture, edition: 2 },
    {
      ...fixture,
      corpus: fixture.corpus.map((word: string) =>
        word === "WARTENS" ? "WARTENSSSS" : word,
      ),
    },
    { ...fixture, corpus: [...fixture.corpus, "1234"] },
    { ...fixture, pool: [{ letters: "AENRSTW", center: "Z" }] },
    null,
  ]) {
    local.put(data);
    assert.deepEqual(decode([], `30.03.2026 ${block}`, local.env), {
      status: 1,
      output: { error: "Invalid edition data", edition: 1 },
    });
  }
});

test("reject unsupported edition rules instead of applying today's rules", (t) => {
  const local = localEdition(t, 1);
  for (const [field, error] of [
    ["spelling", "Unsupported edition rules"],
    ["scoring", "Unsupported edition rules"],
    ["solutionOrder", "Unsupported edition rules"],
    ["draw", "Unsupported draw rule"],
    ["codec", "Unsupported fingerprint codec"],
  ]) {
    local.put({ ...fixture, [field]: "future" });
    assert.deepEqual(decode([], `30.03.2026 ${block}`, local.env), {
      status: 1,
      output: { error, edition: 1 },
    });
  }
});

test("no failure leaks answers, including a round continued after reaching 80", () => {
  for (const [date, text, error] of [
    ["2026-02-29", block, "Invalid puzzle date"],
    ["30.03.2026", block, "Invalid puzzle date"],
    ["2026-03-30", block.slice(1), "Invalid fingerprint"],
    [
      "2026-03-30",
      block.slice(0, 2) + "⠁".repeat(7) + block.slice(2),
      "Noncanonical fingerprint padding",
    ],
    ["2026-03-30", `⠁⠂${"⣿".repeat(19)}`, "Impossible fingerprint rank"],
    ["2026-03-30", "⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠬⠦⢊⣙", "Unfinished round"],
    ["2026-03-29", "⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠄⢕⠿⠣⢢", "Invalid round"],
  ]) {
    assert.deepEqual(decode(["--date", date, "--fingerprint", text]), {
      status: 1,
      output:
        error === "Invalid fingerprint" ? { error } : { error, edition: 1 },
    });
  }
});

test("the date selects the center and swapped discoveries retain their order", () => {
  const swapped = "⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠻⢯⣈⢝";
  const [first, second, ...rest] = expected.answers;
  assert.deepEqual(decode([], `${swapped} 30.03.2026`), {
    status: 0,
    output: { ...expected, answers: [second, first, ...rest] },
  });
  const earlier = "⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠃⠜⢳⢦⠹";
  assert.deepEqual(decode([], `29.03.2026 ${earlier}`), {
    status: 0,
    output: { ...expected, puzzleDate: "2026-03-29", center: "E" },
  });
});
