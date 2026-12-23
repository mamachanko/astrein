import { appendFileSync } from "node:fs";
import { verifiedEdition } from "./archive.ts";
import { publish } from "./publish.ts";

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

const edition = await publish(verifiedEdition(), { repository, sha, token });
if (edition === undefined) {
  console.log(
    `::notice::Skipping superseded build ${sha}. Edition remains a draft.`,
  );
} else {
  appendFileSync(output, `edition=${edition}\n`);
  console.log(
    `Verified https://github.com/${repository}/releases/tag/edition-${edition}`,
  );
}
