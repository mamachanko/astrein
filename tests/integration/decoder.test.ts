import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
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
import { block, expected, share } from "../share-example.ts";

const editions = resolve("tests/fixtures/editions");
const fixture = JSON.parse(readFileSync(join(editions, "1.json"), "utf8"));

function archive(edition = fixture) {
  return {
    ...edition,
    sources: edition.corpus.map(() => ["example"]),
    notices: "Invented for this test.",
  };
}

function release(edition = fixture) {
  return {
    TEST_EDITION: String(edition.edition),
    TEST_RELEASE: JSON.stringify(archive(edition)),
  };
}

function malformed(changes: Record<string, unknown>) {
  return { TEST_RELEASE: JSON.stringify({ ...archive(), ...changes }) };
}

function localEdition(t: TestContext, edition = 1) {
  const home = mkdtempSync(join(tmpdir(), "astrein-decode-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const directory = join(home, ".astrein", "editions");
  const path = join(directory, `${edition}.json`);
  const put = (data: unknown) => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path, JSON.stringify(data));
  };
  return { put, path, env: { HOME: home, ASTREIN_EDITIONS: undefined } };
}

function decode(args: string[], input = "", env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./tests/decoder-release.ts",
      "cli/astrein.ts",
      "decode",
      ...args,
    ],
    {
      env: {
        ...process.env,
        ASTREIN_EDITIONS: editions,
        TEST_EDITION: undefined,
        TEST_RELEASE: undefined,
        TEST_FAULT: undefined,
        ...env,
      },
      encoding: "utf8",
      input,
    },
  );
  assert.equal(result.stderr, "");
  const output = JSON.parse(result.stdout);
  assert.equal(result.stdout, `${JSON.stringify(output, null, 2)}\n`);
  return { status: result.status, output };
}

test("download only the missing edition and read it again offline without npm's cache", (t) => {
  const { env, path } = localEdition(t);
  const npm = join(env.HOME, "npm");
  const online = { ...env, ...release(), npm_config_cache: npm };
  assert.deepEqual(decode([], share, online), { status: 0, output: expected });

  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), archive());
  rmSync(npm, { recursive: true, force: true });
  assert.deepEqual(
    decode(["--date", "2026-03-30", "--fingerprint", block], "", env),
    {
      status: 0,
      output: expected,
    },
  );
});

for (const [failure, fault] of [
  ["missing", { TEST_RELEASE: undefined }],
  ["interrupted", { TEST_FAULT: "interrupt" }],
  ["partial response", { TEST_FAULT: "partial" }],
  ["checksum mismatch", { TEST_FAULT: "checksum" }],
  ["wrong edition", malformed({ edition: 2 })],
  ["damaged JSON", { TEST_RELEASE: '{"edition":1,' }],
  ["empty codec", malformed({ codec: "" })],
  ["only one source list", malformed({ sources: [["example"]] })],
  ["blank source ID", malformed({ sources: archive().sources.with(3, [" "]) })],
  ["missing notices", malformed({ notices: undefined })],
  [
    "duplicate corpus entry",
    release({ ...fixture, corpus: [...fixture.corpus, "WESTEN"] }),
  ],
  [
    "unordered boards",
    malformed({ pool: [fixture.pool[1], fixture.pool[0], fixture.pool[2]] }),
  ],
  [
    "incomplete puzzle",
    release({
      ...fixture,
      corpus: fixture.corpus.filter((word: string) => word !== "WARTENS"),
    }),
  ],
] as const) {
  test(`a failed download leaves no answers and allows a retry (${failure})`, (t) => {
    const { env, path } = localEdition(t);
    const online = { ...env, ...release() };
    assert.deepEqual(decode([], share, { ...online, ...fault }), {
      status: 1,
      output: { error: "Edition unavailable", edition: 1 },
    });
    assert.equal(existsSync(path), false);
    assert.deepEqual(decode([], share, online), {
      status: 0,
      output: expected,
    });
    assert.deepEqual(decode([], share, env), { status: 0, output: expected });
  });
}

test("inserting RASEN shifts the solution positions only for the new edition on the same day", (t) => {
  const { env } = localEdition(t);
  const online = { ...env, ...release() };
  assert.deepEqual(decode([], share, online), { status: 0, output: expected });

  // Independently ranked with Python's math.perm. RASEN becomes solution 3 of
  // 13, moving STERNE to position 4. The player found RASEN instead of WESEN.
  const newer = "30.03.2026 ⠁⠃⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠃⠼⠺⠺⡦";
  const edition = {
    ...fixture,
    edition: 2,
    corpus: [...fixture.corpus, "RASEN"].sort(),
  };
  const result = {
    status: 0,
    output: {
      ...expected,
      edition: 2,
      answers: expected.answers.with(4, {
        word: "RASEN",
        points: 5,
        isogram: false,
      }),
    },
  };
  const update = { ...env, ...release(edition) };
  assert.deepEqual(decode([], newer, { ...update, TEST_FAULT: "interrupt" }), {
    status: 1,
    output: { error: "Edition unavailable", edition: 2 },
  });
  assert.deepEqual(decode([], share, env), { status: 0, output: expected });
  assert.deepEqual(decode([], newer, update), result);
  assert.deepEqual(decode([], share, env), { status: 0, output: expected });
  assert.deepEqual(decode([], newer, env), result);
});

test("decode --date and --fingerprint recover the original result in discovery order", () => {
  assert.deepEqual(decode(["--date", "2026-03-30", "--fingerprint", block]), {
    status: 0,
    output: expected,
  });
});

test("the copied share on stdin gives the same JSON as the explicit flags", () => {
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
  assert.deepEqual(
    decode([], `30.03.2026 ${unknown}`, { TEST_EDITION: "255" }),
    {
      status: 1,
      output: { error: "Edition unavailable", edition: 255 },
    },
  );
  assert.deepEqual(decode([], `30.03.2026 ${unknown.slice(0, -1)}\u2800`), {
    status: 1,
    output: { error: "Invalid fingerprint" },
  });
  assert.deepEqual(decode([], `31.02.2026 ${unknown}`), {
    status: 1,
    output: { error: "Invalid puzzle date", edition: 255 },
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
