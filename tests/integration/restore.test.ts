import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  deployedBuild,
  stageRecovery,
  verifiedBuild,
} from "../../tools/restore.ts";
import { history } from "../merges.ts";

function successfulDeployment() {
  return [
    "Lint",
    "Type check",
    "Unit tests",
    "Production build",
    "Integration tests",
    "Playwright",
    "Deploy to Pages",
    "Verify public site",
  ].map((name) => ({ name, conclusion: "success" }));
}

test("only a main build with a successful deployment and public check can be restored", async (t) => {
  const { cwd, change } = history(t);
  const revision = change("index.html", "known-good", "2026-03-26T14:00:00Z");
  const sha = change(
    "corpus/sources.json",
    "later build",
    "2026-03-26T15:00:00Z",
  );
  const run = { repository: "owner/game", sha, token: "test" };
  const build = {
    head_repository: { full_name: run.repository },
    id: 21,
    head_sha: revision,
    head_branch: "main",
    event: "push",
    conclusion: "success",
  };
  const jobs = successfulDeployment();
  const artifact = {
    name: "github-pages",
    expired: false,
    workflow_run: { id: 21, head_sha: revision },
  };
  let artifacts = [artifact];
  const actions = async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(new Request(url, init).method, "GET");
    if (pathname === "/repos/owner/game/actions/workflows/site.yml/runs") {
      assert.equal(searchParams.get("head_sha"), revision);
      return Response.json({ workflow_runs: [build] });
    }
    if (pathname === "/repos/owner/game/actions/runs/21/artifacts")
      return Response.json({ artifacts });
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
  for (artifacts of [
    [],
    [{ ...artifact, name: "candidate" }],
    [{ ...artifact, expired: true }],
    [{ ...artifact, workflow_run: { id: 21, head_sha: sha } }],
  ]) {
    await assert.rejects(
      verifiedBuild(run, revision, actions, cwd),
      /verified build/i,
    );
  }
  artifacts = [artifact];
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

for (const path of [
  "web/start.ts",
  "web/main.ts",
  "web/round/play.ts",
  "web/round/sharing.ts",
  "web/round/shared.ts",
  "web/round/print.ts",
  "web/round/spielzettel-url.ts",
  "web/round/version.ts",
])
  test(`recovery blocks even a reverted change in ${path}`, async (t) => {
    const { cwd, change } = history(t);
    mkdirSync(join(cwd, "web/round"), { recursive: true });
    const revision = change(path, "sharing off", "2026-03-26T14:00:00Z");
    change(path, "sharing on", "2026-03-27T14:00:00Z");
    const sha = change(path, "sharing off", "2026-03-28T14:00:00Z");
    const run = { repository: "owner/game", token: "test", sha };
    await assert.rejects(
      verifiedBuild(run, revision, async () => Response.error(), cwd),
      /compatible fix/i,
    );
  });

test("the rehearsal uses the deployed build even after a public check failure and an unpublished merge", async (t) => {
  const { cwd, change } = history(t);
  const prior = change("index.html", "known-good", "2026-03-25T14:00:00Z");
  const deployed = change("index.html", "deployed", "2026-03-26T14:00:00Z");
  const sha = change("index.html", "unpublished", "2026-03-27T14:00:00Z");
  const run = { repository: "owner/game", token: "test", sha };
  const jobs = successfulDeployment();
  jobs[jobs.length - 1].conclusion = "failure";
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
    if (pathname === "/repos/owner/game/actions/runs/33/artifacts")
      return Response.json({
        artifacts: [
          {
            name: "github-pages",
            expired: false,
            workflow_run: { id: 33, head_sha: deployed },
          },
        ],
      });
    assert.equal(pathname, "/repos/owner/game/actions/runs/33/jobs");
    return Response.json({ jobs });
  };
  for (const target of [deployed, sha])
    await assert.rejects(deployedBuild(run, target, actions, cwd), /older/i);
  assert.deepEqual(await deployedBuild(run, prior, actions, cwd), {
    revision: deployed,
    id: 33,
  });
  for (const job of jobs) {
    const saved = job.conclusion;
    job.conclusion = "skipped";
    await assert.rejects(
      deployedBuild(run, prior, actions, cwd),
      /verified build/i,
    );
    job.conclusion = saved;
  }
});

test("recovery verifies two complete games and leaves the target bytes untouched", async (t) => {
  const { cwd } = history(t);
  const target = "a".repeat(40);
  const deployed = "b".repeat(40);
  function game(path: string, revision: string, data: string) {
    const directory = join(cwd, path);
    mkdirSync(join(directory, "assets"), { recursive: true });
    const files: Record<string, string> = {
      "index.html": `<meta name="revision" content="${revision}">`,
      "assets/game.js": "client",
      "offline-worker.js": "worker",
      "game.json": data,
    };
    const manifest: Record<string, string> = {};
    for (const [file, contents] of Object.entries(files)) {
      writeFileSync(join(directory, file), contents);
      manifest[file] = `sha256-${hash("sha256", contents, "base64")}`;
    }
    files["offline.json"] = JSON.stringify(manifest);
    writeFileSync(join(directory, "offline.json"), files["offline.json"]);
    return files;
  }
  const original = game("dist", target, "previous corpus");
  const current = game(".rehearsal/newer", deployed, "current corpus");
  const live = { ...current };
  const site = async (url: string, init?: RequestInit) => {
    const request = new Request(url, init);
    assert.equal(request.method, "GET");
    assert.equal(request.headers.get("authorization"), null);
    assert.equal(new URL(url).origin, "https://astrein.maxbrauer.com");
    const path = new URL(url).pathname.slice(1);
    assert.ok(path === "offline.json" || path === "index.html");
    return new Response(live[path]);
  };
  const verify = () => stageRecovery(target, deployed, site, cwd);
  assert.deepEqual(await verify(), {
    manifest: hash("sha256", current["offline.json"]),
    index: hash("sha256", current["index.html"]),
  });
  for (const [file, contents] of Object.entries(original))
    assert.equal(readFileSync(join(cwd, "dist", file), "utf8"), contents);

  await assert.rejects(stageRecovery(deployed, target, site, cwd), /revision/i);
  for (const [dir, files] of [
    ["dist", original],
    [".rehearsal/newer", current],
  ] as const) {
    for (const file of ["assets/game.js", "offline-worker.js", "game.json"]) {
      const path = join(cwd, dir, file);
      writeFileSync(path, "corrupt");
      await assert.rejects(verify(), /integrity/i);
      unlinkSync(path);
      await assert.rejects(verify(), /missing/i);
      writeFileSync(path, files[file]);
    }
    const manifest = JSON.parse(files["offline.json"]);
    delete manifest["game.json"];
    unlinkSync(join(cwd, dir, "game.json"));
    writeFileSync(join(cwd, dir, "offline.json"), JSON.stringify(manifest));
    await assert.rejects(verify(), /missing/i);
    writeFileSync(join(cwd, dir, "game.json"), files["game.json"]);
    manifest["game.json"] = JSON.parse(files["offline.json"])["game.json"];
    delete manifest["assets/game.js"];
    writeFileSync(join(cwd, dir, "offline.json"), JSON.stringify(manifest));
    await assert.rejects(verify(), /integrity/i);
    writeFileSync(join(cwd, dir, "offline.json"), files["offline.json"]);
  }

  for (const file of ["offline.json", "index.html"]) {
    live[file] += " ";
    await assert.rejects(verify(), /deployed/i);
    live[file] = current[file];
  }
});
