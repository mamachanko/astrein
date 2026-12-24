import { hash } from "node:crypto";
import { editionLimitExclusive } from "../../rules/daily.ts";
import {
  type Client,
  github,
  immutableRelease,
  publishDraft,
  type Release,
  releases as listReleases,
  type Run,
} from "../github.ts";
import { activation, mergedEditions, taggedEdition } from "./activation.ts";
import { archive, type EditionData } from "./archive.ts";
import { downloadEdition, type Http, reproduce } from "./read.ts";
import { playerData } from "./site.ts";

function editionNumber(tag: string) {
  const match = /^edition-(0|[1-9]\d*)$/.exec(tag);
  if (!match) return;
  const edition = Number(match[1]);
  if (edition >= editionLimitExclusive)
    throw new RangeError("Invalid edition number");
  return edition;
}

async function editionTags(client: Client) {
  const refs: { ref: string; object: { sha: string } }[] = await client.json(
    "git/matching-refs/tags/edition-",
  );
  const tags = new Map<number, string>();
  for (const { ref, object } of refs) {
    const number = editionNumber(ref.slice("refs/tags/".length));
    if (number !== undefined) tags.set(number, object.sha);
  }
  return tags;
}

async function nextEdition(client: Client, releases: Map<number, Release>) {
  const tags = await editionTags(client);
  const highest = Math.max(-1, ...releases.keys(), ...tags.keys());
  const edition = highest + 1;
  if (edition >= editionLimitExclusive)
    throw new RangeError("Edition numbers exhausted");
  return edition;
}

async function editions(client: Client) {
  const releases = new Map<number, Release>();
  for (const item of await listReleases(client)) {
    const edition = editionNumber(item.tag_name);
    if (edition === undefined) continue;
    if (releases.has(edition))
      throw new Error(`Conflicting releases for ${item.tag_name}`);
    releases.set(edition, item);
  }
  return releases;
}

function verifier(edition: number, inputs: EditionData) {
  const expected = { edition, ...inputs };
  const date = "2026-03-29";
  const puzzle = reproduce(expected, date);
  return (downloaded: typeof expected) => {
    if (JSON.stringify(downloaded) !== JSON.stringify(expected))
      throw new Error("Downloaded edition differs from the verified inputs");
    if (JSON.stringify(reproduce(downloaded, date)) !== JSON.stringify(puzzle))
      throw new Error("Downloaded edition cannot reproduce the puzzle");
  };
}

export async function publish(data: EditionData, run: Run, http: Http = fetch) {
  const client = github(run, http);
  const key = hash("sha256", JSON.stringify(data));
  const body = `Edition inputs SHA-256: ${key}`;
  const releases = await editions(client);
  const existing = [...releases].find(
    ([, item]) =>
      item.body === body || item.assets.some((asset) => asset.label === key),
  );
  const edition = existing?.[0] ?? (await nextEdition(client, releases));
  const tag = `edition-${edition}`;
  const verify = verifier(edition, data);

  if (!existing) {
    // Atomic create. If a simultaneous publisher won, abort and retry from
    // a fresh listing. A stranded tag still consumes its number.
    await client.json("git/refs", "POST", {
      ref: `refs/tags/${tag}`,
      sha: run.sha,
    });
  }
  const published = await publishDraft(client, run, existing?.[1], {
    tag,
    name: `Astrein ${edition}`,
    body,
    key,
    file: archive(data, edition),
  });
  if (!published) return;
  verify(await downloadEdition(run.repository, edition, http));
  return edition;
}

export async function gameFiles(
  run: Run,
  plan: ReturnType<typeof activation>,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  const client = github(run, http);
  const tags = await editionTags(client);
  const files: Record<string, string> = {
    "activation.json": JSON.stringify(plan),
  };
  for (const edition of [plan.active, plan.pending?.edition]) {
    if (edition === undefined) continue;
    const release = await immutableRelease(client, `edition-${edition}`);
    const sha = tags.get(edition);
    if (!sha) throw new Error(`Missing published tag for edition ${edition}`);
    const inputs = taggedEdition(cwd, sha);
    const data = await downloadEdition(run.repository, edition, http);
    verifier(edition, inputs)(data);
    if (
      release.body !==
      `Edition inputs SHA-256: ${hash("sha256", JSON.stringify(inputs))}`
    )
      throw new Error(`Mismatched edition inputs for ${release.tag_name}`);
    files[`editions/${edition}.json`] = playerData(data);
  }
  return files;
}

export async function activationFor(
  run: Run,
  edition: number,
  today: string,
  http: Http = fetch,
  cwd = process.cwd(),
) {
  const client = github(run, http);
  const releases = await editions(client);
  const tags = new Map<number, string>();
  for (const [number, sha] of await editionTags(client)) {
    const release = releases.get(number);
    if (!release || release.draft) continue;
    if (!release.immutable) throw new Error(`Mutable edition ${number}`);
    tags.set(number, sha);
  }
  for (const [number, release] of releases) {
    if (!release.draft && !tags.has(number))
      throw new Error(`Missing published tag for edition ${number}`);
  }
  const changes = mergedEditions(tags, cwd);
  if (changes.at(-1)?.edition !== edition)
    throw new Error("Archived edition does not match the latest merge");
  return activation(changes, today);
}
