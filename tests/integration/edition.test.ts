import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import {
  archive,
  editionData,
  eligibility,
  rulesV1,
  verifiedEdition,
} from "../../tools/editions/archive.ts";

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
  assert.deepEqual(
    data.eligibility,
    JSON.parse(readFileSync("corpus/eligibility.json", "utf8")),
  );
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

test("a candidate cannot use a different frequency snapshot than the one pinned", () => {
  const settings = JSON.parse(readFileSync("corpus/eligibility.json", "utf8"));
  assert.throws(() => eligibility(settings, "REST\n"), /checksum mismatch/i);
});

test("neither eligibility minimum can be negative, fractional or missing", () => {
  const snapshot = readFileSync("corpus/familiarity.txt", "utf8");
  const settings = JSON.parse(readFileSync("corpus/eligibility.json", "utf8"));
  for (const field of ["minimumCommonPoints", "minimumVeryCommonShortWords"]) {
    for (const value of [-1, 0.5, undefined]) {
      assert.throws(
        () => eligibility({ ...settings, [field]: value }, snapshot),
        /nonnegative integers/i,
      );
    }
  }
});

test("the candidate keeps every spelling but counts overlapping forms only once", () => {
  const snapshot = "+MASSE\nMASSE\n+TASTE\n";
  const settings = {
    minimumCommonPoints: 5,
    minimumVeryCommonShortWords: 1,
    familiaritySha256: hash("sha256", snapshot),
  };
  const words = {
    HAMSTER: ["enz"],
    MASSE: ["enz", "letterpress"],
    ["M".repeat(70)]: ["enz"],
    ["T".repeat(70)]: ["enz"],
  };
  const candidate = (minimumCommonPoints: number) =>
    editionData(
      words,
      "",
      rulesV1,
      eligibility({ ...settings, minimumCommonPoints }, snapshot),
    );

  const data = candidate(5);
  assert.deepEqual(data.pool, [{ letters: "AEHMRST", center: "M" }]);
  assert.deepEqual(data.corpus, Object.keys(words).sort());
  assert.deepEqual(data.eligibility, settings);
  assert.throws(() => candidate(6), /no eligible puzzles/i);
});
