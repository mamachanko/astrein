import { appendFileSync } from "node:fs";
import { berlinDate } from "../../rules/daily.ts";
import { verifiedEdition } from "./archive.ts";
import { activationFor, gameFiles, publish } from "./publish.ts";
import { stageGame } from "./site.ts";

const {
  GITHUB_ACTIONS,
  GITHUB_EVENT_NAME,
  GITHUB_REF,
  GITHUB_REPOSITORY: repository,
  GITHUB_SHA: sha,
  GITHUB_OUTPUT: output,
  GH_TOKEN: token,
} = process.env;

if (
  GITHUB_ACTIONS !== "true" ||
  GITHUB_REF !== "refs/heads/main" ||
  (GITHUB_EVENT_NAME !== "push" && GITHUB_EVENT_NAME !== "workflow_dispatch")
)
  throw new Error("Publish editions only from a main branch run");
if (!repository || !sha || !output || !token)
  throw new Error("Missing GitHub Actions environment");

const run = { repository, sha, token };
const edition = await publish(verifiedEdition(), run);
if (edition === undefined) {
  console.log(
    `::notice::Skipping superseded build ${sha}. Edition remains a draft.`,
  );
} else {
  const plan = await activationFor(run, edition, berlinDate(new Date()));
  stageGame("dist", await gameFiles(run, plan));
  console.log("Verified game editions", plan);
  appendFileSync(output, `edition=${edition}\n`);
  console.log(
    `Verified https://github.com/${repository}/releases/tag/edition-${edition}`,
  );
}
