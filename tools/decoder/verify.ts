import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import manifest from "../../cli/package.json" with { type: "json" };

import { publishedDecoder, verificationRelease } from "./release.ts";

type Example = {
  share: string;
  reshare?: string;
  block: string;
  expected: { puzzleDate: string; edition: number };
};

// The invented edition 0 result in the decoder guide. Keep this vector
// independent of the current corpus, encoder and scoring implementation.
const block = "⠁⠁⠁⠁⠁⠁⠁\n⠁⠁⠁⠁⠒⣺⣋\n⣆⠲⣺⡇⢑⣃⠡";
export const example = {
  block,
  share: `https://astrein.maxbrauer.com
29.03.2026
80P · 12W · 1I
🐾

${block}`,
  expected: {
    puzzleDate: "2026-03-29",
    edition: 0,
    letters: "AGINSWX",
    center: "S",
    score: 80,
    wordCount: 12,
    isogramCount: 1,
    answers: [
      { word: "WAGNIS", points: 6, isogram: false },
      { word: "SINGSANG", points: 8, isogram: false },
      { word: "SINNIG", points: 6, isogram: false },
      { word: "WAXINGS", points: 10, isogram: true },
      { word: "ANANAS", points: 6, isogram: false },
      { word: "GASSI", points: 5, isogram: false },
      { word: "AASIG", points: 5, isogram: false },
      { word: "INSASSIN", points: 8, isogram: false },
      { word: "INNINGS", points: 7, isogram: false },
      { word: "SWINGING", points: 8, isogram: false },
      { word: "GANGS", points: 5, isogram: false },
      { word: "SWINGS", points: 6, isogram: false },
    ],
    warnings: [],
  },
};

export function checkDecoder(
  source: string,
  cwd: string,
  { share, reshare, block, expected }: Example = example,
) {
  const cache = mkdtempSync(join(cwd, "npm-cache-"));
  const env = {
    PATH: process.env.PATH,
    HOME: cwd,
    npm_config_ignore_scripts: "true",
    npm_config_update_notifier: "false",
    npm_config_audit: "false",
    npm_config_cache: cache,
    npm_config_registry: "http://127.0.0.1:1",
    npm_config_offline: String(!source.startsWith("http")),
  };
  const npx = execFileSync(
    "npx",
    ["--yes", `--package=${source}`, "astrein", "decode"],
    {
      cwd,
      env,
      input: share,
      encoding: "utf8",
    },
  );
  assert.deepEqual(JSON.parse(npx), expected);
  execFileSync("npm", ["install", "--global", "--prefix", cwd, source], {
    cwd,
    env,
  });
  const installed = join(cwd, "lib/node_modules/astrein/package.json");
  assert.equal(
    JSON.parse(readFileSync(installed, "utf8")).version,
    source.startsWith("http")
      ? verificationRelease().version
      : manifest.version,
  );

  rmSync(cache, { force: true, recursive: true });
  writeFileSync(
    join(cwd, "offline.mjs"),
    "globalThis.fetch = () => process.exit(1);",
  );
  function offline(args: string[], input?: string) {
    const output = execFileSync(join(cwd, "bin/astrein"), ["decode", ...args], {
      cwd,
      env: { ...env, NODE_OPTIONS: "--import=./offline.mjs" },
      input,
      encoding: "utf8",
    });
    assert.deepEqual(JSON.parse(output), expected);
  }
  offline(["--date", expected.puzzleDate, "--fingerprint", block]);
  if (reshare !== undefined) offline([], reshare);
}

export async function verifyPublished(result: Example) {
  const url = await publishedDecoder("mamachanko/astrein");
  const cwd = mkdtempSync(join(tmpdir(), "astrein-verify-"));
  try {
    checkDecoder(url, cwd, result);
    console.log(
      `Verified ${url} with edition ${result.expected.edition} through npx and offline installation.`,
    );
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

if (import.meta.main) await verifyPublished(example);
