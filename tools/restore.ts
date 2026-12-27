import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { github, type Http, type Run } from "./github.ts";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function requireMain(cwd: string, revision: string) {
  const commits = git(cwd, "rev-list", "--first-parent", "HEAD")
    .trim()
    .split("\n");
  const index = commits.indexOf(revision);
  if (index < 0)
    throw new Error("The revision must be in the first-parent history of main");
  return commits.slice(index + 1);
}

export async function verifiedBuild(
  run: Run,
  revision: string,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  if (!/^[0-9a-f]{40}$/.test(revision) || revision === run.sha)
    throw new Error("Provide the full SHA of a previous commit on main");

  requireMain(cwd, revision);
  // Even a reverted change may have written a save on someone's phone.
  const changed = git(
    cwd,
    "rev-list",
    "--first-parent",
    "HEAD",
    `^${revision}`,
    "--",
    "rules",
    "web/start.ts",
    "web/main.ts",
    "web/round/play.ts",
    "web/round/daily-game.ts",
    "web/round/results.ts",
    "web/round/sharing.ts",
    "web/round/shared.ts",
    "web/round/print.ts",
    "web/round/spielzettel-url.ts",
    "web/round/offline.ts",
    "web/round/offline-worker.ts",
    "web/round/version.ts",
  );
  if (changed)
    throw new Error(
      "Rules, sharing, saves or offline support changed. Ship a compatible fix.",
    );

  return deploymentRun(run, revision, "target", http);
}

async function deploymentRun(
  run: Run,
  revision: string,
  role: "target" | "deployed",
  http: Http,
) {
  const client = github(run, http);
  const { workflow_runs } = await client.json(
    `actions/workflows/site.yml/runs?branch=main&head_sha=${revision}`,
  );
  for (const build of workflow_runs) {
    if (
      build.head_sha !== revision ||
      build.head_repository?.full_name !== run.repository ||
      build.head_branch !== "main" ||
      !["push", "workflow_dispatch"].includes(build.event) ||
      (role === "target" && build.conclusion !== "success")
    )
      continue;
    const { jobs } = await client.json(`actions/runs/${build.id}/jobs`);
    const results = new Map(
      jobs.map(({ name, conclusion }: { name: string; conclusion: string }) => [
        name,
        conclusion,
      ]),
    );
    const required = [
      "Lint",
      "Type check",
      "Unit tests",
      "Production build",
      "Integration tests",
      "Playwright",
      "Deploy to Pages",
    ];
    if (!required.every((name) => results.get(name) === "success")) continue;
    const liveCheck = results.get("Verify public site");
    if (
      liveCheck !== build.conclusion ||
      (liveCheck !== "success" &&
        !(role === "deployed" && liveCheck === "failure"))
    )
      continue;
    const { artifacts } = await client.json(
      `actions/runs/${build.id}/artifacts`,
    );
    const pages = artifacts.filter(
      (item: { name: string }) => item.name === "github-pages",
    );
    if (
      pages.length === 1 &&
      pages[0].expired === false &&
      pages[0].workflow_run?.id === build.id &&
      pages[0].workflow_run.head_sha === revision
    )
      return build.id;
  }
  throw new Error(`No verified build for ${revision}`);
}

async function live(http: Http, path: string) {
  const response = await http(`https://astrein.maxbrauer.com/${path}`, {
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error(`Cannot read deployed ${path}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function deployedBuild(
  run: Run,
  target: string,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  const html = await live(http, "index.html");
  const revision = /<meta name="revision" content="([a-f0-9]{40})">/.exec(
    html.toString(),
  )?.[1];
  if (!revision) throw new Error("Missing deployed revision");
  if (!requireMain(cwd, revision).includes(target))
    throw new Error("The target must be older than the deployed revision");
  const id = await deploymentRun(run, revision, "deployed", http);
  return { revision, id };
}

export async function stageRecovery(
  target: string,
  deployed: string,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  function artifact(path: string, revision: string) {
    const directory = join(cwd, path);
    const index = readFileSync(join(directory, "index.html"));
    if (!index.includes(`<meta name="revision" content="${revision}">`))
      throw new Error(`Unexpected revision in ${path}`);
    const manifest = readFileSync(join(directory, "offline.json"));
    const files = JSON.parse(manifest.toString());
    const missing = new Set([
      "index.html",
      "offline-worker.js",
      "game.json",
      ...Object.keys(files),
    ]);
    for (const entry of readdirSync(directory, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isDirectory()) continue;
      const filename = join(entry.parentPath, entry.name);
      const file = relative(directory, filename).replaceAll("\\", "/");
      if (!entry.isFile()) throw new Error(`Unexpected file type: ${file}`);
      if (file === "offline.json") continue;
      const digest = hash("sha256", readFileSync(filename), "base64");
      if (files[file] !== `sha256-${digest}`)
        throw new Error(`Integrity check failed: ${path}/${file}`);
      missing.delete(file);
    }
    if (missing.size)
      throw new Error(`Missing files in ${path}: ${[...missing].join(", ")}`);
    return { manifest: hash("sha256", manifest), index: hash("sha256", index) };
  }
  artifact("dist", target);
  const current = artifact(".rehearsal/newer", deployed);
  if (
    hash("sha256", await live(http, "index.html")) !== current.index ||
    hash("sha256", await live(http, "offline.json")) !== current.manifest
  )
    throw new Error(
      "Deployed site differs from the selected rehearsal artifact",
    );
  return current;
}

if (import.meta.main) {
  if (
    process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    process.env.GITHUB_REF !== "refs/heads/main"
  )
    throw new Error("Recovery requires a manual run on main");
  const output = process.env.GITHUB_OUTPUT;
  if (!output) throw new Error("Missing GitHub output");
  const revision = process.env.ASTREIN_RESTORE;
  if (!revision) throw new Error("A game revision is required");

  if (process.argv[2] === "select") {
    const {
      GITHUB_REPOSITORY: repository,
      GITHUB_SHA: sha,
      GH_TOKEN: token,
    } = process.env;
    if (process.env.GITHUB_ACTIONS !== "true" || !repository || !sha || !token)
      throw new Error("Missing GitHub Actions environment");
    const run = { repository, sha, token };
    const id = await verifiedBuild(run, revision);
    console.log(
      `Restoring ${revision} from https://github.com/${repository}/actions/runs/${id}`,
    );
    const deployed = await deployedBuild(run, revision);
    console.log(
      `Rehearsing saves from ${deployed.revision} using run ${deployed.id}`,
    );
    appendFileSync(
      output,
      `run=${id}\nnewer=${deployed.id}\ndeployed=${deployed.revision}\n`,
    );
  } else if (process.argv[2] === "stage") {
    const deployed = process.env.ASTREIN_DEPLOYED;
    if (!deployed) throw new Error("Missing deployed revision");
    const { manifest, index } = await stageRecovery(revision, deployed);
    appendFileSync(output, `manifest=${manifest}\nindex=${index}\n`);
  } else throw new Error("Expected select or stage");
}
