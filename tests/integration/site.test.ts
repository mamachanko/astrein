import { hash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasNoindex } from "../indexing.ts";
import { builtPages } from "../pages.ts";

test("every page in the Pages artifact opts out of indexing", () => {
  for (const page of builtPages()) {
    assert.ok(
      hasNoindex(readFileSync(`dist/${page}`, "utf8")),
      `Missing noindex in ${page}`,
    );
  }
});

test("the complete game download checks the final bytes of each playable file", () => {
  const files = JSON.parse(readFileSync("dist/offline.json", "utf8"));
  const { active, pending } = JSON.parse(
    readFileSync("dist/activation.json", "utf8"),
  );
  const editions = pending ? [active, pending.edition] : [active];
  for (const path of [
    "index.html",
    "activation.json",
    ...editions.map((number) => `editions/${number}.json`),
  ])
    assert.ok(files[path], path);
  for (const [path, digest] of Object.entries(files))
    assert.equal(
      digest,
      `sha256-${hash("sha256", readFileSync(`dist/${path}`), "base64")}`,
      path,
    );
});

test("the newest playable edition contains exactly the reviewed words and credits", () => {
  const { active, pending } = JSON.parse(
    readFileSync("dist/activation.json", "utf8"),
  );
  const number = pending?.edition ?? active;
  const data = JSON.parse(readFileSync(`dist/editions/${number}.json`, "utf8"));
  assert.equal(data.edition, number);
  const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
  assert.deepEqual(data.corpus, Object.keys(words));
  assert.equal(data.notices, readFileSync("corpus/CREDITS.txt", "utf8"));
});
