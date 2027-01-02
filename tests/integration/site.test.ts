import { hash } from "node:crypto";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import type { Board } from "../../rules/daily.ts";
import type { Credit } from "../../rules/game-data.ts";
import {
  communityNotice,
  selectionCredits,
  selectionNotices,
  unwantedNotice,
} from "../../tools/corpus/notices.ts";
import { checkNoindex } from "../indexing.ts";
import { builtPages, expectedRevision } from "../pages.ts";

function wordList(file: "community.txt" | "unwanted.txt") {
  const text = readFileSync(`corpus/${file}`, "utf8");
  return new Set(text.split("\n").filter(Boolean));
}

test("every page in the Pages artifact opts out of indexing", () => {
  for (const page of builtPages()) {
    checkNoindex(readFileSync(`dist/${page}`, "utf8"), page);
  }
});

test("the complete game download checks the final bytes of each playable file", () => {
  const files = JSON.parse(readFileSync("dist/offline.json", "utf8"));
  for (const path of ["index.html", "offline-worker.js", "game.json"])
    assert.ok(files[path], path);
  const shipped = globSync("**/*", { cwd: "dist", withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative("dist", join(entry.parentPath, entry.name)).replaceAll(
        "\\",
        "/",
      ),
    );
  assert.deepEqual(
    shipped.sort(),
    ["offline.json", ...Object.keys(files)].sort(),
  );
  for (const [path, digest] of Object.entries(files))
    assert.equal(
      digest,
      `sha256-${hash("sha256", readFileSync(`dist/${path}`), "base64")}`,
      path,
    );
});

test("the site identifies the selected build and new builds ship the latest reviewed corpus", () => {
  assert.ok(
    readFileSync("dist/index.html", "utf8").includes(
      `<meta name="revision" content="${expectedRevision()}">`,
    ),
  );
  if (process.env.ASTREIN_RESTORE) return;
  const data = JSON.parse(readFileSync("dist/game.json", "utf8"));
  assert.deepEqual(Object.keys(data).sort(), [
    "corpus",
    "notices",
    "pool",
    "sources",
  ]);
  const keys: string[] = data.pool.map(
    ({ letters, center }: Board) => letters + center,
  );
  assert.ok(keys.length > 0);
  assert.ok(keys.every((key, index) => !index || key > keys[index - 1]));
  const expected: Record<string, Credit> = {
    ...JSON.parse(readFileSync("corpus/sources.json", "utf8")),
    ...selectionCredits,
  };
  assert.deepEqual(
    Object.keys(data.sources).sort(),
    Object.keys(expected).sort(),
  );
  for (const [id, { name, url, notice }] of Object.entries(expected)) {
    const credit = data.sources[id];
    assert.deepEqual(Object.keys(credit).sort(), ["name", "notice", "url"]);
    assert.deepEqual(credit, { name, url, notice });
  }
  assert.equal(
    data.notices,
    readFileSync("corpus/CREDITS.txt", "utf8") +
      selectionNotices +
      (wordList("community.txt").size ? communityNotice : "") +
      (wordList("unwanted.txt").size ? unwantedNotice : ""),
  );
});

// Captured independently from the reviewed adjective and noun comparisons.
test("the download contains exactly the reviewed selection plus community words, minus unwanted words, and the original ordered pool", () => {
  if (process.env.ASTREIN_RESTORE) return;
  const game = JSON.parse(readFileSync("dist/game.json", "utf8"));
  const digest = (array: unknown) => hash("sha256", JSON.stringify(array));
  const community = wordList("community.txt");
  const unwanted = wordList("unwanted.txt");
  const words: string[] = game.corpus;
  assert.ok(words.every((word, i) => !i || word > words[i - 1]));
  assert.ok(!words.some((word) => unwanted.has(word)));
  const reviewed = words
    .filter((word) => !community.has(word))
    .concat(...unwanted)
    .sort();
  for (const word of [
    "MAENNERARM",
    "MAENNERARME",
    "EDELSTEIN",
    "EDELSTEINE",
    "ARMEN",
    "ARMREIFEN",
    "KLEINKRIMINELLEN",
    "DATENARMEN",
    "VORARMEN",
    "FERNSTEINEN",
  ])
    assert.ok(reviewed.includes(word), word);
  for (const word of ["MAENNERARMEN", "EDELSTEINEN"])
    assert.ok(!reviewed.includes(word), word);
  assert.equal(
    digest(reviewed),
    "666898176ccc18a12afc9b5b580da176608bff596f5294c60e23b02c6c47ac83",
  );
  assert.equal(
    digest(game.pool),
    "bf28f78746543552e03386d5e13e8f2612c00066c0589a887a4341bd0a644c08",
  );
  assert.equal(reviewed.length, 205_784);
  assert.equal(words.length, reviewed.length + community.size - unwanted.size);
  assert.equal(game.pool.length, 9_121);
  assert.equal(
    new Set(game.pool.map(({ letters }: Board) => letters)).size,
    1_848,
  );
});
