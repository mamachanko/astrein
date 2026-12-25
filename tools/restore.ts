import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { appendFileSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isEditionNumber } from "../rules/edition.ts";
import { isPuzzleDate } from "../rules/daily.ts";
import { decoderRelease } from "./decoder/release.ts";
import { gameFiles } from "./editions/publish.ts";
import type { Http } from "./editions/read.ts";
import { stageGame } from "./editions/site.ts";
import {
  github,
  immutableRelease,
  publicationRun,
  type Run,
} from "./github.ts";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function requireMain(cwd: string, revision: string) {
  if (
    !git(cwd, "rev-list", "--first-parent", "HEAD")
      .split("\n")
      .includes(revision)
  )
    throw new Error("The client must be in the first-parent history of main");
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
    "corpus/sources.json",
    "web/main.ts",
    "web/round/daily-game.ts",
    "web/round/results.ts",
    "web/round/sharing.ts",
    "web/round/offline.ts",
    "web/round/offline-worker.ts",
  );
  if (changed)
    throw new Error(
      "Rules, sources, sharing, saves or offline support changed. Ship a compatible fix.",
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
    const required = [
      "Production build",
      "Deploy to Pages",
      role === "target"
        ? "Verify public site"
        : "Verify the archived game before deployment",
    ];
    if (
      required.every((name) =>
        jobs.some(
          (job: { name: string; conclusion: string }) =>
            job.name === name && job.conclusion === "success",
        ),
      )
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
  return response.text();
}

export async function deployedBuild(
  run: Run,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  const html = await live(http, "index.html");
  const revision = /<meta name="revision" content="([a-f0-9]{40})">/.exec(
    html,
  )?.[1];
  if (!revision) throw new Error("Missing deployed revision");
  requireMain(cwd, revision);
  const id = await deploymentRun(run, revision, "deployed", http);
  const decoder = JSON.parse(
    git(cwd, "show", `${revision}:cli/package.json`),
  ).version;
  await immutableRelease(github(run, http), decoderRelease(decoder).tag);
  return { revision, id, decoder };
}

export async function stageRecovery(
  run: Run,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  const plan = JSON.parse(await live(http, "activation.json"));
  if (
    !isEditionNumber(plan?.active) ||
    (plan.pending !== undefined &&
      (!isEditionNumber(plan.pending?.edition) ||
        !isPuzzleDate(plan.pending.from)))
  )
    throw new Error("Invalid deployed activation plan");
  const deployed = await live(http, "offline.json");
  const manifest = JSON.parse(deployed);
  const files = await gameFiles(run, plan, http, cwd);
  for (const [file, contents] of Object.entries(files))
    if (manifest[file] !== `sha256-${hash("sha256", contents, "base64")}`)
      throw new Error(`Deployed data differs from verified downloads: ${file}`);
  const newer = join(cwd, ".rehearsal/newer");
  for (const file of ["index.html", ...globSync("assets/*", { cwd: newer })]) {
    const bytes = readFileSync(join(newer, file));
    if (manifest[file] !== `sha256-${hash("sha256", bytes, "base64")}`)
      throw new Error(
        `Deployed client differs from rehearsal artifact: ${file}`,
      );
  }
  writeFileSync(join(cwd, ".rehearsal/deployed.json"), deployed);
  stageGame(join(cwd, "dist"), files);
  console.log("Preserving verified editions", plan);
  return hash("sha256", deployed);
}

if (import.meta.main) {
  if (
    process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    process.env.GITHUB_REF !== "refs/heads/main"
  )
    throw new Error("Recovery requires a manual run on main");
  const run = publicationRun();
  const { repository, output } = run;
  const revision = process.env.ASTREIN_RESTORE;
  if (!revision) throw new Error("A client revision is required");

  if (process.argv[2] === "select") {
    const id = await verifiedBuild(run, revision);
    console.log(
      `Restoring ${revision} from https://github.com/${repository}/actions/runs/${id}`,
    );
    const deployed = await deployedBuild(run);
    console.log(
      `Rehearsing saves from ${deployed.revision} using run ${deployed.id}`,
    );
    appendFileSync(
      output,
      `run=${id}\nnewer=${deployed.id}\ndeployed=${deployed.revision}\ndecoder=${deployed.decoder}\n`,
    );
  } else if (process.argv[2] === "stage") {
    const manifest = await stageRecovery(run);
    appendFileSync(output, `manifest=${manifest}\n`);
  } else throw new Error("Expected select or stage");
}
