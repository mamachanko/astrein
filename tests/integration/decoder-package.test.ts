import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import manifest from "../../cli/package.json" with { type: "json" };
import {
  publishDecoder,
  publishedDecoder,
} from "../../tools/decoder/release.ts";
import { checkDecoder } from "../../tools/decoder/verify.ts";
import { ReleaseServer } from "../release-server.ts";
import { share, expected, block } from "../share-example.ts";

const { version } = manifest;
const name = `astrein-${version}.tgz`;
const tarball = resolve("dist-decoder", name);
const url = `https://github.com/owner/game/releases/download/decoder-v${version}/${name}`;
const run = { repository: "owner/game", token: "test", sha: "a".repeat(40) };

const directory = mkdtempSync(join(tmpdir(), "astrein-package-"));
after(() => rmSync(directory, { recursive: true, force: true }));

function pack(destination: string) {
  execFileSync("npm", ["run", "pack:decoder", "--", destination], {
    env: { ...process.env, npm_config_offline: "true" },
  });
}

// The main-branch workflow uploads these exact tested bytes.
before(() => pack("dist-decoder"));

test("the decoder tarball is identical across two clean builds", () => {
  pack(directory);
  assert.deepEqual(readFileSync(tarball), readFileSync(join(directory, name)));
});

test("the public package contains just the executable, manifest, guide and MIT notice", () => {
  const files = execFileSync("tar", ["-tf", tarball], { encoding: "utf8" });
  assert.deepEqual(files.trim().split("\n").sort(), [
    "package/LICENSE",
    "package/README.md",
    "package/astrein.js",
    "package/package.json",
  ]);
  const read = (file: string) =>
    execFileSync("tar", ["-xOf", tarball, `package/${file}`], {
      encoding: "utf8",
    });
  const manifest = JSON.parse(read("package.json"));
  assert.equal(manifest.name, "astrein");
  assert.equal(manifest.version, version);
  assert.deepEqual(manifest.bin, { astrein: "astrein.js" });
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.scripts, undefined);
  assert.equal(
    /^decoder=(.+)$/m.exec(read("README.md"))?.[1],
    `https://github.com/mamachanko/astrein/releases/download/decoder-v${version}/${name}`,
    "The guide must install the packed decoder version",
  );
  assert.equal(read("LICENSE"), readFileSync("LICENSE", "utf8"));
  assert.match(read("astrein.js"), /^#!\/usr\/bin\/env node\n/);
});

test("the public version has a permanent tarball and checksum, even after a data-only merge", async () => {
  const server = new ReleaseServer();
  const bytes = readFileSync(tarball);
  assert.equal(await publishDecoder(bytes, run, server.fetch), url);
  assert.equal(server.releases[0].immutable, true);
  assert.deepEqual(
    Buffer.from(await (await server.fetch(url)).arrayBuffer()),
    bytes,
  );
  assert.equal(
    await (await server.fetch(`${url}.sha256`)).text(),
    `${hash("sha256", bytes)}  ${name}\n`,
  );
  server.main = "b".repeat(40);
  assert.equal(
    await publishDecoder(bytes, { ...run, sha: server.main }, server.fetch),
    url,
  );
  assert.equal(server.releases.length, 1);
});

function recipientHome() {
  const home = mkdtempSync(join(directory, "recipient-"));
  const editions = join(home, ".astrein", "editions");
  mkdirSync(editions, { recursive: true });
  copyFileSync("tests/fixtures/editions/1.json", join(editions, "1.json"));
  return home;
}

test("npx and an offline installation read the same result outside the checkout", () => {
  checkDecoder(tarball, recipientHome(), { share, expected, block });
});

test("a successful first decode cannot mask a changed history message", () => {
  assert.throws(
    () =>
      checkDecoder(tarball, recipientHome(), {
        share,
        expected,
        block,
        reshare: share.replace("80P", "81P"),
      }),
    /warnings/,
  );
});

test("the decoder release command refuses branches and pull requests", () => {
  for (const [GITHUB_EVENT_NAME, GITHUB_REF] of [
    ["pull_request", "refs/heads/main"],
    ["workflow_dispatch", "refs/heads/feature"],
  ]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, ["tools/decoder/release.ts"], {
          env: { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME, GITHUB_REF },
          stdio: "pipe",
        }),
      /only.*main/i,
    );
  }
});

test("the published decoder check rejects damaged bytes without publishing a replacement", async () => {
  const server = new ReleaseServer();
  const bytes = readFileSync(tarball);
  await publishDecoder(bytes, run, server.fetch);
  assert.equal(await publishedDecoder(run.repository, server.fetch), url);
  server.files.set(server.releases[0].assets[0].id, Buffer.from("damaged"));
  await assert.rejects(
    publishedDecoder(run.repository, server.fetch),
    /checksum/,
  );
});

test("only identical bytes resume an interrupted draft or reuse a published version", async () => {
  const server = new ReleaseServer();
  const bytes = readFileSync(tarball);
  const changed = Buffer.from("unversioned change");
  server.main = "b".repeat(40);
  assert.equal(await publishDecoder(bytes, run, server.fetch), undefined);
  assert.equal(server.releases[0].draft, true);
  const retry = { ...run, sha: server.main };
  await assert.rejects(publishDecoder(changed, retry, server.fetch), /draft/);
  assert.equal(await publishDecoder(bytes, retry, server.fetch), url);
  await assert.rejects(publishDecoder(changed, retry, server.fetch), /version/);
  assert.equal(await publishDecoder(bytes, retry, server.fetch), url);
  assert.equal(server.releases.length, 1);
});

test("an existing decoder tag cannot attach a new release to a different commit", async () => {
  const server = new ReleaseServer();
  server.tags.set(`refs/tags/decoder-v${version}`, "b".repeat(40));
  await assert.rejects(
    publishDecoder(readFileSync(tarball), run, server.fetch),
    /tag/,
  );
  assert.equal(server.releases.length, 0);
});
