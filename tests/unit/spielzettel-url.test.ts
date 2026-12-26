import assert from "node:assert/strict";
import test from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  readSpielzettel,
  spielzettelUrl,
} from "../../web/round/spielzettel-url.ts";
import { comparisonSpielzettel, sampleSpielzettel } from "../spielzettel.ts";

const site = "https://astrein.example/test/?daily#old";

function unpack(link: string) {
  const { hash } = new URL(link);
  assert.match(hash, /^#z=[\w-]+$/);
  return JSON.parse(
    gunzipSync(Buffer.from(hash.slice(3), "base64url")).toString(),
  );
}

test("a Spielzettel carries the board, answers and exact events on the static result route", async () => {
  const link = await spielzettelUrl(sampleSpielzettel, site);
  assert.equal(link.split("#")[0], "https://astrein.example/test/?runde=1");
  assert.deepEqual(unpack(link), sampleSpielzettel);
});

test("the largest answer list keeps exact events at QR-H capacity and switches to totals one byte later", async () => {
  // All words score one point, so the first 80 alphabetically form the example.
  const words = Array.from(
    { length: 160 },
    (_, i) =>
      `S${i
        .toString(7)
        .padStart(3, "0")
        .replace(/\d/g, (digit) => "AENRSTW"[Number(digit)])}`,
  );
  const optimal = words.slice(0, 80);
  const answers = words.slice(80).reverse();
  const events = `A${answers
    .slice(1)
    .map((_, i) => `${"M".repeat(i)}DRRA`)
    .join("")}`;
  for (const ticket of [
    sampleSpielzettel,
    { ...comparisonSpielzettel, optimal },
  ]) {
    const record = {
      ...ticket,
      answers,
      details: { minutes: 45, events },
    };
    const saved = structuredClone(record);
    const ordinary = await spielzettelUrl(record, site);
    // Extend the deployment path, independent of the platform's gzip output.
    const path = `https://astrein.example/test/${"x".repeat(1273 - ordinary.length)}`;
    const exact = await spielzettelUrl(record, path);
    assert.equal(exact.length, 1273);
    assert.deepEqual(unpack(exact), saved);
    assert.deepEqual(
      (await readSpielzettel(new URL(exact).hash))?.record,
      saved,
    );
    const compact = await spielzettelUrl(record, `${path}x`);
    assert.ok(compact.length <= 1273);
    const expected = {
      ...saved,
      details: {
        minutes: 45,
        counts: { shuffles: 3081, duplicates: 79, rejected: 158 },
      },
    };
    assert.deepEqual(unpack(compact), expected);
    const recovered = await readSpielzettel(new URL(compact).hash);
    assert.equal(recovered?.answers.length, 80);
    if (ticket.v === 2) assert.equal(recovered?.optimal?.length, 80);
    assert.deepEqual(recovered?.record, expected);
    assert.deepEqual(record, saved);
  }
});

test("even highly compressible events respect the recipient's unpacked size limit", async () => {
  const record = {
    ...sampleSpielzettel,
    details: { minutes: 38, events: "M".repeat(65536) + "A".repeat(12) },
  };
  assert.deepEqual(unpack(await spielzettelUrl(record, site)), {
    ...record,
    details: {
      minutes: 38,
      counts: { shuffles: 65536, duplicates: 0, rejected: 0 },
    },
  });
});

test("missing details remain unknown and an unrepresentable result never loses answers", async () => {
  const record = { ...sampleSpielzettel, details: null };
  assert.deepEqual(unpack(await spielzettelUrl(record, site)), record);
  await assert.rejects(
    spielzettelUrl(record, `https://astrein.example/${"x".repeat(1273)}`),
  );
});

test("the fragment holds a gzip member with UTF-8 JSON, encoded as URL-safe Base64", async () => {
  const hash = `#z=${gzipSync(JSON.stringify(sampleSpielzettel)).toString("base64url")}`;
  assert.deepEqual((await readSpielzettel(hash))?.record, sampleSpielzettel);
});

test("the reader rejects corrupt, oversized and invalid UTF-8 fragments", async () => {
  const json = JSON.stringify(sampleSpielzettel);
  const zipped = gzipSync(json).toString("base64url");
  // A gzip comment can bloat even an otherwise tiny record.
  const large = Buffer.from(zipped, "base64url");
  large[3] |= 16;
  const comment = Buffer.alloc(3072, 65);
  const bloated = Buffer.concat([
    large.subarray(0, 10),
    comment,
    Buffer.of(0),
    large.subarray(10),
  ]);
  const malformed = Buffer.concat([
    Buffer.from('{"extra":"'),
    Buffer.of(255),
    Buffer.from(`",${json.slice(1)}`),
  ]);
  for (const hash of [
    `#x=${zipped}`,
    "#z=!",
    `#z=${zipped.slice(0, -4)}`,
    `#z=${bloated.toString("base64url")}`,
    `#z=${gzipSync(" ".repeat(65536) + json).toString("base64url")}`,
    `#z=${gzipSync(malformed).toString("base64url")}`,
  ])
    assert.equal(await readSpielzettel(hash), undefined);
});

test("version two announces the comparison route and the fragment carries the entire example", async () => {
  const link = await spielzettelUrl(comparisonSpielzettel, site);
  assert.equal(link.split("#")[0], "https://astrein.example/test/?runde=2");
  assert.deepEqual(unpack(link), comparisonSpielzettel);
  assert.deepEqual(
    (await readSpielzettel(new URL(link).hash))?.record,
    comparisonSpielzettel,
  );
});
