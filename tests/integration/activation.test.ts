import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import {
  activationFor,
  gameFiles,
  publish,
} from "../../tools/editions/publish.ts";
import { editionData, rulesV1 } from "../../tools/editions/archive.ts";
import { ReleaseServer } from "../release-server.ts";

function history(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "astrein-merges-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "corpus"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "--quiet");
  const change = (file: string, text: string, instant: string) => {
    writeFileSync(join(cwd, file), text);
    git("add", file);
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Astrein",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-qm",
        "Merge",
        "--no-gpg-sign",
      ],
      {
        cwd,
        env: {
          ...process.env,
          GIT_AUTHOR_DATE: "2026-03-20T12:00:00Z",
          GIT_COMMITTER_DATE: instant,
        },
      },
    );
    return git("rev-parse", "HEAD");
  };
  return { cwd, change };
}

const corpus = "corpus/generated.json";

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
  return { server, stage: () => gameFiles(next, plan, server.fetch, cwd) };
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
