import { downloadEdition, reproduce } from "../../tools/editions/read.ts";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { drawPuzzle } from "../../rules/daily.ts";
import { decodeFingerprint } from "../../rules/fingerprint.ts";
import { editionData } from "../../tools/editions/archive.ts";
import { publish } from "../../tools/editions/publish.ts";
import { ReleaseServer } from "../release-server.ts";

const long = "E".repeat(70);
const example = editionData(
  { STEIRAN: ["example"], [long]: ["example"] },
  "Invented for this test.",
);
const run = { repository: "owner/game", token: "test", sha: "a".repeat(40) };

async function puzzle(server: ReleaseServer, edition: number) {
  const response = await server.fetch(
    `https://github.com/owner/game/releases/download/edition-${edition}/${edition}.json.gz`,
  );
  assert.equal(response.status, 200);
  const data = JSON.parse(gunzipSync(await response.arrayBuffer()).toString());
  return {
    ...drawPuzzle(
      { ...data, corpus: new Set<string>(data.corpus) },
      "2026-03-29",
    ),
    codec: data.codec,
  };
}

test("a permanent download reproduces the ordered solutions and decodes the finishing word", async () => {
  const server = new ReleaseServer();
  assert.equal(await publish(example, run, server.fetch), 0);
  const first = await puzzle(server, 0);
  assert.equal(first.center, "E");
  assert.equal(first.letters, "AEINRST");
  assert.deepEqual(first.solutions, [long, "STEIRAN"]);
  // Rank 4 is the last of two permutations, following the empty list and two singletons.
  const share = `${"⠁".repeat(20)}⠅`;
  assert.deepEqual(decodeFingerprint(first, share).answers, [
    { word: "STEIRAN", points: 10 },
    { word: long, points: 70 },
  ]);
});

const update = editionData(
  { STEIRAN: ["example"], [long]: ["example"], AARE: ["example"] },
  example.notices,
);
const next = { ...run, sha: "b".repeat(40) };

test("a merge during upload leaves a private draft for the current build to resume", async () => {
  const server = new ReleaseServer();
  const mergeDuringUpload = async (url: string, init?: RequestInit) => {
    const response = await server.fetch(url, init);
    if (new URL(url).host === "uploads.github.com") server.main = next.sha;
    return response;
  };
  assert.equal(await publish(example, run, mergeDuringUpload), undefined);
  assert.equal(server.releases[0].draft, true);
  await assert.rejects(
    downloadEdition(run.repository, 0, server.fetch),
    /download/i,
  );
  assert.equal(await publish(example, next, server.fetch), 0);
  assert.equal(server.releases.length, 1);
  assert.deepEqual((await puzzle(server, 0)).solutions, [long, "STEIRAN"]);
});

test("a new spelling shifts positions only in its edition, even across a rollback", async () => {
  const server = new ReleaseServer();
  assert.equal(await publish(example, run, server.fetch), 0);
  server.main = next.sha;
  assert.equal(await publish(example, next, server.fetch), 0); // visual change
  assert.equal(await publish(update, next, server.fetch), 1);
  assert.deepEqual((await puzzle(server, 1)).solutions, [
    "AARE",
    long,
    "STEIRAN",
  ]);
  server.main = run.sha;
  assert.equal(await publish(example, run, server.fetch), 0);
  assert.equal(server.releases.length, 2);
  const old = await puzzle(server, 0);
  assert.deepEqual(old.solutions, [long, "STEIRAN"]);
  assert.equal(decodeFingerprint(old, `${"⠁".repeat(20)}⠅`).score, 80);
  const newer = await puzzle(server, 1);
  // Ranks 4–9 are pairs. Indices [2, 1] encode the last pair.
  assert.equal(decodeFingerprint(newer, `⠁⠂${"⠁".repeat(18)}⠊`).score, 80);
});

test("every deployment requires both immutable status and a fresh, intact anonymous download", async () => {
  for (const fault of ["mutable", "missing", "archive", "checksum"]) {
    const server = new ReleaseServer();
    await publish(example, run, server.fetch);
    if (fault === "mutable") server.releases[0].immutable = false;
    else if (fault === "missing") server.files.clear();
    else {
      const match = fault === "archive" ? ".gz" : ".sha256";
      const file = server.releases[0].assets.find((a) =>
        a.name.endsWith(match),
      );
      assert.ok(file);
      server.files.set(file.id, Buffer.from("damaged"));
    }
    await assert.rejects(
      publish(example, next, server.fetch),
      /immutable|checksum|download/i,
    );
    assert.equal(server.releases.length, 1);
  }
});

test("interrupted uploads resume the matching authenticated draft without replacing an asset", async () => {
  for (const stop of ["releases", "0.json.gz", "0.json.gz.sha256"]) {
    const server = new ReleaseServer();
    const interrupt = async (url: string, init?: RequestInit) => {
      const response = await server.fetch(url, init);
      const target =
        new URL(url).searchParams.get("name") ?? url.split("/").at(-1);
      if (init?.method === "POST" && target === stop)
        throw new Error("Disconnected");
      return response;
    };
    await assert.rejects(publish(example, run, interrupt), /Disconnected/);
    assert.deepEqual(
      server.releases.map((item) => item.draft),
      [true],
    );
    server.main = next.sha;
    assert.equal(await publish(example, next, server.fetch), 0);
    assert.deepEqual(
      server.releases.map((item) => item.draft),
      [false],
    );
  }
});

test("concurrent merges can never publish different data under the same tag", async () => {
  const server = new ReleaseServer();
  const results = await Promise.allSettled([
    publish(example, run, server.fetch),
    publish(update, next, server.fetch),
  ]);
  assert.ok(
    results.some((entry) => entry.status === "fulfilled" && entry.value === 0),
  );
  const old = await publish(example, run, server.fetch);
  server.main = next.sha;
  const added = await publish(update, next, server.fetch);
  assert.ok(old !== undefined && added !== undefined);
  assert.notEqual(old, added);
  assert.deepEqual((await puzzle(server, old)).solutions, [long, "STEIRAN"]);
  assert.deepEqual((await puzzle(server, added)).solutions, [
    "AARE",
    long,
    "STEIRAN",
  ]);
  assert.equal(server.releases.length, 2);
});

test("only canonical edition tags reserve numbers", async () => {
  const server = new ReleaseServer();
  server.tags.set("refs/tags/edition-065024", next.sha);
  assert.equal(await publish(example, run, server.fetch), 0);
  assert.equal(server.tags.get("refs/tags/edition-065024"), next.sha);
});

test("the last identifier is usable and a later change cannot recycle a gap", async () => {
  const server = new ReleaseServer();
  server.tags.set("refs/tags/edition-65023", "c".repeat(40));
  assert.equal(await publish(example, run, server.fetch), 65_024);
  await assert.rejects(publish(update, next, server.fetch), /exhausted/i);
  assert.equal(server.releases.length, 1);
  assert.equal(server.tags.size, 2);
  assert.equal(await publish(example, next, server.fetch), 65_024);
});

test("a corrupt upload stays private and cannot be passed off as a verified draft", async () => {
  const server = new ReleaseServer();
  const damage = async (url: string, init?: RequestInit) => {
    const response = await server.fetch(url, init);
    if (new URL(url).host === "uploads.github.com") {
      const file = await response.clone().json();
      server.files.set(file.id, Buffer.from("corrupt draft"));
    }
    return response;
  };
  await assert.rejects(publish(example, run, damage), /draft checksum/i);
  await assert.rejects(publish(example, next, server.fetch), /draft checksum/i);
  assert.deepEqual(
    server.releases.map((item) => item.draft),
    [true],
  );
});

test("a failed GitHub upload can leave an empty starter asset for the next run", async () => {
  const server = new ReleaseServer();
  const interrupt = async (url: string, init?: RequestInit) => {
    const response = await server.fetch(url, init);
    if (new URL(url).host === "uploads.github.com") {
      const file = server.releases[0].assets[0];
      file.state = "starter";
      server.files.set(file.id, Buffer.alloc(0));
      return new Response(null, { status: 502 });
    }
    return response;
  };
  await assert.rejects(publish(example, run, interrupt), /502/);
  server.main = next.sha;
  assert.equal(await publish(example, next, server.fetch), 0);
  assert.deepEqual((await puzzle(server, 0)).solutions, [long, "STEIRAN"]);
});

test("the publishing command refuses PR and branch runs before contacting GitHub", () => {
  for (const [GITHUB_EVENT_NAME, GITHUB_REF] of [
    ["pull_request", "refs/heads/main"],
    ["workflow_dispatch", "refs/heads/test"],
  ]) {
    const result = spawnSync(process.execPath, ["tools/editions/release.ts"], {
      encoding: "utf8",
      env: { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME, GITHUB_REF },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /only.*main/i);
  }
});

test("the archive reader checks the public bytes against the exact edition and rule set", async () => {
  const server = new ReleaseServer();
  const edition = await publish(example, run, server.fetch);
  assert.equal(edition, 0);
  const old = await downloadEdition(run.repository, edition, server.fetch);
  assert.deepEqual(reproduce(old, "2026-03-29"), {
    edition: 0,
    date: "2026-03-29",
    letters: "AEINRST",
    center: "E",
    solutions: [long, "STEIRAN"],
    points: 80,
  });
  assert.throws(
    () => reproduce({ ...old, scoring: "unknown" }, "2026-03-29"),
    /unsupported/i,
  );
});

test("a retry after losing the tag creation response cannot reuse that reservation", async () => {
  const server = new ReleaseServer();
  const interrupt = async (url: string, init?: RequestInit) => {
    const response = await server.fetch(url, init);
    if (url.endsWith("/git/refs")) throw new Error("Disconnected");
    return response;
  };
  await assert.rejects(publish(example, run, interrupt), /Disconnected/);
  assert.equal(await publish(example, run, server.fetch), 1);
  assert.equal(await publish(example, next, server.fetch), 1);
  assert.deepEqual(
    server.releases.map((item) => item.tag_name),
    ["edition-1"],
  );
});

test("identical contenders racing for a free number leave one readable edition on retry", async () => {
  const server = new ReleaseServer();
  await Promise.allSettled([
    publish(example, run, server.fetch),
    publish(example, next, server.fetch),
  ]);
  server.main = next.sha;
  assert.equal(await publish(example, next, server.fetch), 0);
  assert.equal(server.releases.length, 1);
});

test("the publisher refuses a rule it cannot reproduce before making a release", async () => {
  const server = new ReleaseServer();
  await assert.rejects(
    publish({ ...example, scoring: "unknown" }, run, server.fetch),
    /unsupported/i,
  );
  assert.equal(server.releases.length, 0);
});
