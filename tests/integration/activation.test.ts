import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test, { type TestContext } from "node:test";
import { drawPuzzle } from "../../rules/daily.ts";
import { decodeFingerprint } from "../../rules/fingerprint.ts";
import { taggedEdition } from "../../tools/editions/activation.ts";
import { editionData, rulesV1 } from "../../tools/editions/archive.ts";
import {
  activationFor,
  gameFiles,
  publish,
} from "../../tools/editions/publish.ts";
import { downloadEdition } from "../../tools/editions/read.ts";
import { writeManifest } from "../../tools/editions/site.ts";
import { stageRecovery } from "../../tools/restore.ts";
import { history } from "../merges.ts";
import { ReleaseServer } from "../release-server.ts";

const corpus = "corpus/generated.json";

test("tuning eligibility alone preserves the old pool and activates the new one the next Berlin day", async (t) => {
  const { cwd, change } = history(t);
  const server = new ReleaseServer();
  const snapshot = ["+SEES", "E".repeat(80), "S".repeat(90)].join("\n");
  const words = Object.fromEntries(
    ["STEIRAN", "A".repeat(70), "SEES", "E".repeat(80), "S".repeat(90)].map(
      (word) => [word, ["test"]],
    ),
  );
  const settings = (minimumCommonPoints: number) =>
    JSON.stringify({
      minimumCommonPoints,
      minimumVeryCommonShortWords: 1,
      familiaritySha256: hash("sha256", snapshot),
    });
  const first = "2026-03-26T14:00:00Z";
  change("corpus/CREDITS.txt", "Example", first);
  const original = change(corpus, JSON.stringify({ words }), first);
  change("corpus/familiarity.txt", snapshot, "2026-03-27T14:00:00Z");
  const filtered = change(
    "corpus/eligibility.json",
    settings(80),
    "2026-03-27T15:00:00Z",
  );
  const tuned = change(
    "corpus/eligibility.json",
    settings(90),
    "2026-03-29T22:00:00Z",
  );
  const run = { repository: "owner/game", token: "test", sha: tuned };
  for (const [number, sha] of [original, filtered, tuned].entries()) {
    server.main = sha;
    const data = taggedEdition(cwd, sha);
    assert.deepEqual(
      data.pool.map((b) => b.center),
      [["A", "E", "S"], ["E", "S"], ["S"]][number],
    );
    assert.equal(await publish(data, { ...run, sha }, server.fetch), number);
  }
  const archived = await downloadEdition(run.repository, 0, server.fetch);
  const old = drawPuzzle(
    { ...archived, corpus: new Set(archived.corpus) },
    "2026-03-27",
  );
  assert.equal(old.center, "A");
  assert.deepEqual(old.solutions, ["A".repeat(70), "STEIRAN"]);
  const result = decodeFingerprint(
    { ...old, codec: archived.codec },
    `${"⠁".repeat(20)}⠅`,
  );
  assert.deepEqual(result.answers, [
    { word: "STEIRAN", points: 10 },
    { word: "A".repeat(70), points: 70 },
  ]);

  const plan = await activationFor(run, 2, "2026-03-30", server.fetch, cwd);
  assert.deepEqual(plan, {
    active: 1,
    pending: { edition: 2, from: "2026-03-31" },
  });
  const staged = await gameFiles(run, plan, server.fetch, cwd);
  const active = JSON.parse(staged["editions/1.json"]);
  const pending = JSON.parse(staged["editions/2.json"]);
  assert.deepEqual(active.corpus, pending.corpus);
  assert.deepEqual(active.pool, [
    { letters: "AEINRST", center: "E" },
    { letters: "AEINRST", center: "S" },
  ]);
  assert.deepEqual(pending.pool, [{ letters: "AEINRST", center: "S" }]);
  assert.deepEqual(
    await activationFor(run, 2, "2026-03-31", server.fetch, cwd),
    { active: 2 },
  );
});

test("a tag with invalid eligibility settings cannot use the original draw", (t) => {
  const { cwd, change } = history(t);
  const day = "2026-03-26T14:00:00Z";
  change("corpus/CREDITS.txt", notices, day);
  change(corpus, JSON.stringify({ words }), day);
  change("corpus/familiarity.txt", long, day);
  const invalid = change("corpus/eligibility.json", "null", day);
  assert.throws(() => taggedEdition(cwd, invalid), /eligibility minimums/i);
});

test("the first-parent merge dates survive deferred publication and a later client-only merge", async (t) => {
  const { cwd, change } = history(t);
  const first = change(corpus, "a", "2026-03-26T14:00:00Z");
  change(corpus, "not-published", "2026-03-27T17:00:00Z");
  const second = change(corpus, "b", "2026-03-29T22:00:00Z");
  change(corpus, "c", "2026-03-30T21:59:59Z");
  mkdirSync(join(cwd, "tools/editions"), { recursive: true });
  mkdirSync(join(cwd, "rules"));
  change("rules/v1.json", JSON.stringify(rulesV1), "2026-03-31T04:00:00Z");
  change("tools/editions/archive.ts", "refactor", "2026-03-31T08:00:00Z");
  const tag = change("index.html", "visual", "2026-03-31T12:00:00Z");
  const server = new ReleaseServer();
  const run = { repository: "owner/game", token: "test", sha: tag };
  for (const sha of [first, second, tag]) {
    server.main = sha;
    const data = editionData(
      { STEIRAN: ["test"], ["E".repeat(70)]: ["test"] },
      sha,
    );
    await publish(data, { ...run, sha }, server.fetch);
  }
  assert.deepEqual(
    await activationFor(run, 2, "2026-03-30", server.fetch, cwd),
    {
      active: 0,
      pending: { edition: 2, from: "2026-03-31" },
    },
  );
  assert.deepEqual(
    await activationFor(run, 2, "2026-03-31", server.fetch, cwd),
    { active: 2 },
  );
  server.tags.delete("refs/tags/edition-0");
  await assert.rejects(
    activationFor(run, 2, "2026-03-30", server.fetch, cwd),
    /missing.*tag/i,
  );
  server.tags.set("refs/tags/edition-0", first);
  const revert = change(corpus, "a", "2026-03-31T22:00:00Z");
  assert.deepEqual(
    await activationFor(
      { ...run, sha: revert },
      0,
      "2026-04-01",
      server.fetch,
      cwd,
    ),
    {
      active: 2,
      pending: { edition: 0, from: "2026-04-02" },
    },
  );
});

test("restoring superseded unpublished inputs on Wednesday first makes them eligible Thursday", async (t) => {
  const { cwd, change } = history(t);
  const first = change(corpus, "a", "2026-03-26T14:00:00Z");
  change(corpus, "b", "2026-03-30T12:00:00Z");
  change(corpus, "c", "2026-03-30T16:00:00Z");
  const restored = change(corpus, "b", "2026-04-01T12:00:00Z");
  const server = new ReleaseServer();
  const run = { repository: "owner/game", token: "test", sha: restored };
  for (const sha of [first, restored]) {
    server.main = sha;
    await publish(
      editionData({ STEIRAN: ["test"], ["E".repeat(70)]: ["test"] }, sha),
      { ...run, sha },
      server.fetch,
    );
  }
  assert.deepEqual(
    await activationFor(run, 1, "2026-04-01", server.fetch, cwd),
    { active: 0, pending: { edition: 1, from: "2026-04-02" } },
  );
});

const notices = "Invented for this test.\n";
const long = "E".repeat(70);
const words = { STEIRAN: ["example"], [long]: ["example"] };

async function deployment(t: TestContext, published = words) {
  const { cwd, change } = history(t);
  const server = new ReleaseServer();
  change("corpus/CREDITS.txt", notices, "2026-03-26T14:00:00Z");
  const first = change(
    corpus,
    JSON.stringify({ words }),
    "2026-03-26T15:00:00Z",
  );
  const run = { repository: "owner/game", token: "test", sha: first };
  server.main = first;
  await publish(editionData(published, notices), run, server.fetch);
  mkdirSync(join(cwd, "rules"));
  change("rules/v1.json", JSON.stringify(rulesV1), "2026-03-27T15:00:00Z");
  const updated = { ...words, AARE: ["example"] };
  const sha = change(
    corpus,
    JSON.stringify({ words: updated }),
    "2026-03-30T14:00:00Z",
  );
  server.main = sha;
  await publish(editionData(updated, notices), { ...run, sha }, server.fetch);
  const next = { ...run, sha };
  const plan = await activationFor(next, 1, "2026-03-30", server.fetch, cwd);
  return {
    server,
    cwd,
    run: next,
    stage: () => gameFiles(next, plan, server.fetch, cwd),
  };
}

test("the public game verifies the older active download against the tagged inputs", async (t) => {
  const { stage } = await deployment(t, { ...words, RIESEN: ["example"] });
  await assert.rejects(stage(), /differs from the verified inputs/);
});

test("the public game ships only immutable, readable active and pending editions", async (t) => {
  const { server, stage } = await deployment(t);
  const staged = await stage();
  assert.deepEqual(JSON.parse(staged["activation.json"]), {
    active: 0,
    pending: { edition: 1, from: "2026-03-31" },
  });
  const old = JSON.parse(staged["editions/0.json"]);
  assert.deepEqual(old.corpus, [long, "STEIRAN"]);
  assert.equal(old.notices, notices);
  const current = JSON.parse(staged["editions/1.json"]);
  assert.deepEqual(current.corpus, ["AARE", long, "STEIRAN"]);
  for (const release of server.releases) {
    release.immutable = false;
    await assert.rejects(stage(), /immutable/);
    release.immutable = true;
  }
  server.files.delete(server.releases[0].assets[0].id);
  await assert.rejects(stage(), /checksum/);
});

test("restoring only the client retains the live plan and both immutable editions", async (t) => {
  const { cwd, run, stage, server } = await deployment(t);
  const deployed = await stage();
  writeFileSync(
    join(cwd, corpus),
    JSON.stringify({ words: { UNPUBLISHED: [] } }),
  );
  writeFileSync(join(cwd, "corpus/CREDITS.txt"), "Unpublished credits");
  const manifest: Record<string, string> = {};
  for (const [file, contents] of Object.entries(deployed))
    manifest[file] = `sha256-${hash("sha256", contents, "base64")}`;
  const newer = join(cwd, ".rehearsal/newer");
  mkdirSync(join(newer, "assets"), { recursive: true });
  const html = `<meta name="revision" content="${run.sha}">`;
  writeFileSync(join(newer, "index.html"), html);
  writeFileSync(join(newer, "assets/game.js"), "verified client");
  manifest["index.html"] = `sha256-${hash("sha256", html, "base64")}`;
  manifest["assets/game.js"] =
    `sha256-${hash("sha256", "verified client", "base64")}`;
  const site = async (url: string, init?: RequestInit) => {
    assert.equal(new Request(url, init).method, "GET");
    if (url === "https://astrein.maxbrauer.com/activation.json")
      return new Response(deployed["activation.json"]);
    if (url === "https://astrein.maxbrauer.com/offline.json")
      return Response.json(manifest);
    return server.fetch(url, init);
  };
  mkdirSync(join(cwd, "dist/editions"), { recursive: true });
  const read = (file: string) => readFileSync(join(cwd, "dist", file), "utf8");
  const index =
    '<html><head><meta name="robots" content="noindex"></head></html>';
  writeFileSync(join(cwd, "dist/index.html"), index);
  writeFileSync(join(cwd, "dist/editions/42.json"), "Obsolete local copy");

  for (const file of Object.keys(deployed)) {
    const original = manifest[file];
    manifest[file] = "stale";
    await assert.rejects(stageRecovery(run, site, cwd), /deployed data/i);
    assert.equal(read("editions/42.json"), "Obsolete local copy");
    manifest[file] = original;
  }
  const plan = deployed["activation.json"];
  const valid = manifest["activation.json"];
  for (const bad of [
    {},
    { active: 0, pending: { edition: 1, from: "2026-02-31" } },
  ]) {
    const bytes = JSON.stringify(bad);
    deployed["activation.json"] = bytes;
    manifest["activation.json"] = `sha256-${hash("sha256", bytes, "base64")}`;
    await assert.rejects(stageRecovery(run, site, cwd), /activation/i);
  }
  deployed["activation.json"] = plan;
  manifest["activation.json"] = valid;
  writeFileSync(join(newer, "assets/game.js"), "other client");
  await assert.rejects(stageRecovery(run, site, cwd), /deployed client/i);
  writeFileSync(join(newer, "assets/game.js"), "verified client");
  assert.equal(
    await stageRecovery(run, site, cwd),
    hash("sha256", JSON.stringify(manifest)),
  );

  assert.equal(read("index.html"), index);
  assert.throws(() => read("editions/42.json"), /ENOENT/);
  for (const [file, contents] of Object.entries(deployed)) {
    assert.equal(read(file), contents);
    assert.equal(JSON.parse(read("offline.json"))[file], manifest[file]);
  }

  const check = (restore: string) =>
    spawnSync(
      process.execPath,
      ["--test", resolve("tests/integration/site.test.ts")],
      { cwd, env: { ASTREIN_RESTORE: restore }, encoding: "utf8" },
    );
  const recovered = check("a".repeat(40));
  assert.equal(recovered.status, 0, recovered.stdout + recovered.stderr);
  assert.notEqual(check("").status, 0, "New builds must match the checkout");

  writeFileSync(
    join(cwd, "dist/editions/0.json"),
    "Changed after verification",
  );
  writeManifest(join(cwd, "dist"));
  const changed = check("a".repeat(40));
  assert.equal(changed.status, 1);
  assert.match(changed.stdout, /editions\/0.json/);
});
