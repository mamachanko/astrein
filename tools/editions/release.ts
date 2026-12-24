import { appendFileSync } from "node:fs";
import { berlinDate } from "../../rules/daily.ts";
import { publicationRun } from "../github.ts";
import { verifiedEdition } from "./archive.ts";
import { activationFor, gameFiles, publish } from "./publish.ts";
import { stageGame } from "./site.ts";

const run = publicationRun();
const { repository, sha, output } = run;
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
