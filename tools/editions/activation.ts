import { execFileSync } from "node:child_process";
import { berlinDate } from "../../rules/daily.ts";
import {
  editionData,
  eligibility,
  eligibilityFile,
  familiarityFile,
  rulesV1,
} from "./archive.ts";

type Change = { merged: string; edition: number };

export function activation(changes: Change[], today: string) {
  let active = changes[0].edition;
  let pending: { edition: number; from: string } | undefined;
  for (const { merged, edition } of changes) {
    const day = berlinDate(new Date(merged));
    // Launch the first filtered draw on its merge date, before public play.
    const earlyLaunch = edition === 1 && day === "2026-12-25" && today === day;
    if (day < today || earlyLaunch) {
      active = edition;
      pending = undefined;
    } else if (active === edition) pending = undefined;
    else {
      const next = new Date(day);
      next.setUTCDate(next.getUTCDate() + 1);
      pending = { edition, from: next.toISOString().slice(0, 10) };
    }
  }
  return pending ? { active, pending } : { active };
}

const generated = "corpus/generated.json";
const credits = "corpus/CREDITS.txt";
const ruleFile = "rules/v1.json";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
  });
}

function configurationAt(cwd: string, sha: string) {
  function optionalJson(file: string, fallback?: typeof rulesV1) {
    return git(cwd, "ls-tree", sha, "--", file)
      ? JSON.parse(git(cwd, "show", `${sha}:${file}`))
      : fallback;
  }

  // The first archived edition pre-dates separate rules and eligibility.
  return {
    rules: optionalJson(ruleFile, rulesV1),
    settings: optionalJson(eligibilityFile),
  };
}

export function taggedEdition(cwd: string, sha: string) {
  const { words } = JSON.parse(git(cwd, "show", `${sha}:${generated}`));
  const notices = git(cwd, "show", `${sha}:${credits}`);
  const { rules, settings } = configurationAt(cwd, sha);
  const selection =
    settings === undefined
      ? undefined
      : eligibility(settings, git(cwd, "show", `${sha}:${familiarityFile}`));
  return editionData(words, notices, rules, selection);
}

// A visual-only retry keeps the start of the uninterrupted run of inputs
// at the tag. Earlier, superseded matches were never published.
export function mergedEditions(tags: Map<number, string>, cwd = process.cwd()) {
  if (git(cwd, "rev-parse", "--is-shallow-repository").trim() !== "false")
    throw new Error("Complete main history required for activation");
  function inputs(sha: string) {
    return (
      git(cwd, "ls-tree", sha, "--", generated, credits, familiarityFile) +
      JSON.stringify(configurationAt(cwd, sha))
    );
  }
  const tagged = new Map(Array.from(tags, ([edition, sha]) => [sha, edition]));
  const changed = new Set(
    git(
      cwd,
      "rev-list",
      "--first-parent",
      "HEAD",
      "--",
      generated,
      credits,
      eligibilityFile,
      familiarityFile,
      ruleFile,
    )
      .trim()
      .split("\n"),
  );
  const commits = git(
    cwd,
    "log",
    "--first-parent",
    "--reverse",
    "--format=%H %ct",
  ).trim();
  const known = new Map<string, number>();
  const changes: Change[] = [];
  let key = "";
  let merged = "";
  for (const change of commits.split("\n")) {
    const [sha, timestamp] = change.split(" ");
    if (!changed.has(sha) && !tagged.has(sha)) continue;
    const next = inputs(sha);
    if (key !== next) {
      key = next;
      merged = new Date(Number(timestamp) * 1000).toISOString();
    }
    const tag = tagged.get(sha);
    if (tag !== undefined) known.set(key, tag);
    const edition = known.get(key);
    if (edition !== undefined && edition !== changes.at(-1)?.edition)
      changes.push({ merged, edition });
  }
  return changes;
}
