import { hash } from "node:crypto";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import type { Board } from "../../rules/daily.ts";
import { checkNoindex } from "../indexing.ts";
import { builtPages, expectedRevision } from "../pages.ts";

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
  const keys = data.pool.map(({ letters, center }: Board) => letters + center);
  assert.ok(keys.length > 0);
  assert.deepEqual(keys, [...new Set(keys)].sort());
  const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
  assert.deepEqual(data.corpus, Object.keys(words));
  assert.deepEqual(
    data.sources,
    JSON.parse(readFileSync("corpus/sources.json", "utf8")),
  );
  assert.equal(data.notices, readFileSync("corpus/CREDITS.txt", "utf8"));
});
