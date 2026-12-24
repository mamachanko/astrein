import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { publishedDecoder } from "../../tools/decoder/release.ts";
import { releaseFile } from "../../tools/github.ts";
import { deployedBuild, verifiedBuild } from "../../tools/restore.ts";
import { history } from "../merges.ts";

test("only a main build with a successful deployment and public check can be restored", async (t) => {
  const { cwd, change } = history(t);
  const revision = change("index.html", "known-good", "2026-03-26T14:00:00Z");
  const sha = change("index.html", "later build", "2026-03-26T15:00:00Z");
  const run = { repository: "owner/game", sha, token: "test" };
  const build = {
    head_repository: { full_name: run.repository },
    id: 21,
    head_sha: revision,
    head_branch: "main",
    event: "push",
    conclusion: "success",
  };
  const jobs = [
    { name: "Production build", conclusion: "success" },
    { name: "Deploy to Pages", conclusion: "success" },
    { name: "Verify public site", conclusion: "success" },
  ];
  const actions = async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(new Request(url, init).method, "GET");
    if (pathname === "/repos/owner/game/actions/workflows/site.yml/runs") {
      assert.equal(searchParams.get("head_sha"), revision);
      return Response.json({ workflow_runs: [build] });
    }
    assert.equal(pathname, "/repos/owner/game/actions/runs/21/jobs");
    return Response.json({ jobs });
  };
  for (const job of jobs) {
    for (const failure of ["failure", "skipped"]) {
      job.conclusion = failure;
      await assert.rejects(
        verifiedBuild(run, revision, actions, cwd),
        /verified build/i,
      );
    }
    job.conclusion = "success";
  }
  assert.equal(await verifiedBuild(run, revision, actions, cwd), 21);
  for (const change of [
    { event: "pull_request" },
    { head_branch: "other" },
    { head_repository: { full_name: "fork/game" } },
    { head_sha: run.sha },
    { conclusion: "failure" },
  ]) {
    const saved = { ...build };
    Object.assign(build, change);
    await assert.rejects(
      verifiedBuild(run, revision, actions, cwd),
      /verified build/i,
    );
    Object.assign(build, saved);
  }
  for (const ref of [
    "release",
    "HEAD~1",
    revision.slice(0, 8),
    `${revision}\n`,
    run.sha,
  ])
    await assert.rejects(
      verifiedBuild(run, ref, actions, cwd),
      /previous commit/i,
    );

  mkdirSync(join(cwd, "web/round"), { recursive: true });
  const path = "web/round/daily-game.ts";
  const changed = change(path, "New save format", "2026-03-27T14:00:00Z");
  await assert.rejects(
    verifiedBuild({ ...run, sha: changed }, revision, actions, cwd),
    /compatible fix/i,
  );
});

test("recovery requires a manual dispatch from main", () => {
  for (const [GITHUB_EVENT_NAME, GITHUB_REF] of [
    ["push", "refs/heads/main"],
    ["workflow_dispatch", "refs/heads/other"],
  ]) {
    const result = spawnSync(process.execPath, ["tools/restore.ts", "select"], {
      encoding: "utf8",
      env: { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME, GITHUB_REF },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /manual.*main/i);
  }
});

for (const path of ["web/main.ts", "web/round/sharing.ts"])
  test(`recovery preserves sharing changes in ${path}`, async (t) => {
    const { cwd, change } = history(t);
    mkdirSync(join(cwd, "web/round"), { recursive: true });
    const revision = change(path, "sharing off", "2026-03-26T14:00:00Z");
    const sha = change(path, "sharing on", "2026-03-27T14:00:00Z");
    const run = { repository: "owner/game", token: "test", sha };
    await assert.rejects(
      verifiedBuild(run, revision, async () => Response.error(), cwd),
      /compatible fix/i,
    );
  });

test("the rehearsal uses the deployed build and decoder even after a public check failure and an unpublished merge", async (t) => {
  const { cwd, change } = history(t);
  mkdirSync(join(cwd, "cli"));
  const deployed = change(
    "cli/package.json",
    '{"version":"1.0.0"}',
    "2026-03-26T14:00:00Z",
  );
  const sha = change(
    "cli/package.json",
    '{"version":"1.0.1"}',
    "2026-03-27T14:00:00Z",
  );
  const run = { repository: "owner/game", token: "test", sha };
  const jobs = [
    { name: "Production build", conclusion: "success" },
    {
      name: "Verify the archived game before deployment",
      conclusion: "success",
    },
    { name: "Deploy to Pages", conclusion: "success" },
    { name: "Verify public site", conclusion: "failure" },
  ];
  const decoder = { tag_name: "decoder-v1.0.0", draft: false, immutable: true };
  const actions = async (url: string, init?: RequestInit) => {
    const { pathname, searchParams, host } = new URL(url);
    const request = new Request(url, init);
    assert.equal(request.method, "GET");
    if (host === "astrein.maxbrauer.com") {
      assert.equal(request.headers.get("authorization"), null);
      return new Response(`<meta name="revision" content="${deployed}">`);
    }
    if (pathname === "/repos/owner/game/actions/workflows/site.yml/runs") {
      assert.equal(searchParams.get("head_sha"), deployed);
      assert.notEqual(searchParams.get("status"), "success");
      return Response.json({
        workflow_runs: [
          {
            head_repository: { full_name: run.repository },
            id: 33,
            head_sha: deployed,
            head_branch: "main",
            event: "push",
            conclusion: "failure",
          },
        ],
      });
    }
    if (pathname === "/repos/owner/game/releases/tags/decoder-v1.0.0")
      return Response.json(decoder);
    assert.equal(pathname, "/repos/owner/game/actions/runs/33/jobs");
    return Response.json({ jobs });
  };
  assert.deepEqual(await deployedBuild(run, actions, cwd), {
    revision: deployed,
    id: 33,
    decoder: "1.0.0",
  });
  decoder.immutable = false;
  await assert.rejects(deployedBuild(run, actions, cwd), /immutable/i);
  decoder.immutable = true;
  jobs[2].conclusion = "skipped";
  await assert.rejects(deployedBuild(run, actions, cwd), /verified build/i);
});

test("recovery verifies the deployed decoder download independently of the checkout", async (t) => {
  const env = process.env;
  t.after(() => {
    process.env = env;
  });
  process.env = {
    ...env,
    ASTREIN_RESTORE: "a".repeat(40),
    ASTREIN_DEPLOYED_DECODER: "0.9.9",
  };
  const url =
    "https://github.com/owner/game/releases/download/decoder-v0.9.9/astrein-0.9.9.tgz";
  const { checksum } = releaseFile(
    "astrein-0.9.9.tgz",
    Buffer.from("published"),
  );
  const download = async (path: string) => {
    if (path === url) return new Response("published");
    if (path === `${url}.sha256`) return new Response(checksum);
    return new Response(null, { status: 404 });
  };
  assert.equal(await publishedDecoder("owner/game", download), url);
  delete process.env.ASTREIN_RESTORE;
  await assert.rejects(
    publishedDecoder("owner/game", download),
    /cannot download/i,
  );
});
