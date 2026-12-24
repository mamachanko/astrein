import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { archive, verifiedEdition } from "../../tools/editions/archive.ts";

test("the release archive carries the verified corpus, credits and ordered pool", () => {
  const { bytes, checksum } = archive(verifiedEdition(), 23);
  assert.equal(checksum, `${hash("sha256", bytes)}  23.json.gz\n`);
  const data = JSON.parse(gunzipSync(bytes).toString());
  assert.equal(data.edition, 23);
  assert.equal(data.draw, "fmix32-v1");
  assert.equal(data.codec, "ordered-v1");
  assert.equal(data.spelling, "az-v1");
  assert.equal(data.scoring, "points-v1");
  assert.equal(data.solutionOrder, "az-v1");
  assert.equal(data.notices, readFileSync("corpus/CREDITS.txt", "utf8"));
  const { words } = JSON.parse(readFileSync("corpus/generated.json", "utf8"));
  assert.deepEqual(data.corpus, Object.keys(words));
  assert.deepEqual(data.sources, Object.values(words));
  const keys = data.pool.map(
    ({ letters, center }: { letters: string; center: string }) =>
      letters + center,
  );
  assert.ok(keys.length > 0);
  assert.deepEqual(keys, [...new Set(keys)].sort());
});
