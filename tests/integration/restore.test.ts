import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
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

test("the rehearsal uses the deployed build even after a public check failure and an unpublished merge", async (t) => {
  const { cwd, change } = history(t);
  const deployed = change("index.html", "deployed", "2026-03-26T14:00:00Z");
  const sha = change("index.html", "unpublished", "2026-03-27T14:00:00Z");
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
    assert.equal(pathname, "/repos/owner/game/actions/runs/33/jobs");
    return Response.json({ jobs });
  };
  assert.deepEqual(await deployedBuild(run, actions, cwd), {
    revision: deployed,
    id: 33,
  });
  jobs[2].conclusion = "skipped";
  await assert.rejects(deployedBuild(run, actions, cwd), /verified build/i);
});
