import { hash } from "node:crypto";
import { editionLimitExclusive } from "../../rules/daily.ts";
import { activation, mergedEditions, taggedEdition } from "./activation.ts";
import { archive, type EditionData } from "./archive.ts";
import { downloadEdition, type Http, reproduce } from "./read.ts";
import { playerData } from "./site.ts";

type Run = { repository: string; token: string; sha: string };
type Asset = {
  label: string;
  id: number;
  name: string;
  state: string;
  digest: string;
};
type Release = {
  id: number;
  tag_name: string;
  body: string;
  assets: Asset[];
  draft: boolean;
  immutable: boolean;
};

function github({ repository, token }: Run, http: Http) {
  async function request(url: string, init: RequestInit) {
    const response = await http(url, {
      ...init,
      headers: { authorization: `Bearer ${token}`, ...init.headers },
    });
    if (!response.ok)
      throw new Error(`GitHub returned ${response.status} for ${url}`);
    return response;
  }
  const api = `https://api.github.com/repos/${repository}`;
  return {
    async json(path: string, method = "GET", data?: object) {
      const response = await request(`${api}/${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      return response.json();
    },
    async discardStarter(id: number) {
      await request(`${api}/releases/assets/${id}`, { method: "DELETE" });
    },
    async readAsset(id: number) {
      const response = await request(`${api}/releases/assets/${id}`, {
        headers: { accept: "application/octet-stream" },
      });
      return Buffer.from(await response.arrayBuffer());
    },
    async upload(release: Release, name: string, bytes: Buffer, key: string) {
      const url = `https://uploads.github.com/repos/${repository}/releases/${release.id}/assets?name=${name}&label=${key}`;
      await request(url, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: new Uint8Array(bytes),
      });
    },
  };
}

type Client = ReturnType<typeof github>;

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
  for (let page = 1; ; page++) {
    const items: Release[] = await client.json(
      `releases?per_page=100&page=${page}`,
    );
    for (const item of items) {
      const edition = editionNumber(item.tag_name);
      if (edition === undefined) continue;
      if (releases.has(edition))
        throw new Error(`Conflicting releases for ${item.tag_name}`);
      releases.set(edition, item);
    }
    if (items.length < 100) return releases;
  }
}

async function prepareDraft(
  client: Client,
  release: Release,
  data: EditionData,
  edition: number,
  key: string,
) {
  const tag = `edition-${edition}`;
  const { bytes, checksum } = archive(data, edition);
  const name = `${edition}.json.gz`;
  const files = new Map([
    [name, bytes],
    [`${name}.sha256`, Buffer.from(checksum)],
  ]);
  if (
    !release.draft ||
    release.tag_name !== tag ||
    release.body !== `Edition inputs SHA-256: ${key}` ||
    release.assets.some((asset) => !files.has(asset.name))
  )
    throw new Error(`Unexpected draft for ${tag}`);
  for (const [filename, expected] of files) {
    const previous = release.assets.find((file) => file.name === filename);
    if (previous?.state === "starter") await client.discardStarter(previous.id);
    if (!previous || previous.state === "starter")
      await client.upload(release, filename, expected, key);
  }
  const ready: Release = await client.json(`releases/${release.id}`);
  if (
    !ready.draft ||
    ready.tag_name !== tag ||
    ready.assets.length !== files.size
  )
    throw new Error(`Incomplete draft for ${tag}`);
  for (const [filename, expected] of files) {
    const asset = ready.assets.find((file) => file.name === filename);
    if (
      asset?.state !== "uploaded" ||
      asset.label !== key ||
      asset.digest !== `sha256:${hash("sha256", expected)}` ||
      !(await client.readAsset(asset.id)).equals(expected)
    )
      throw new Error(`Draft checksum mismatch for ${filename}`);
  }
}

async function immutableRelease(client: Client, edition: number) {
  const tag = `edition-${edition}`;
  const release: Release = await client.json(`releases/tags/${tag}`);
  if (release.tag_name !== tag || release.draft || release.immutable !== true)
    throw new Error(`Expected an immutable published release for ${tag}`);
  return release;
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
  const release: Release =
    existing?.[1] ??
    (await client.json("releases", "POST", {
      tag_name: tag,
      target_commitish: run.sha,
      name: `Astrein ${edition}`,
      body,
      draft: true,
    }));
  if (release.draft) {
    await prepareDraft(client, release, data, edition, key);
    const head = await client.json("commits/main");
    if (head.sha !== run.sha) return;
    await client.json(`releases/${release.id}`, "PATCH", {
      draft: false,
      make_latest: "false",
    });
  }

  await immutableRelease(client, edition);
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
    const release = await immutableRelease(client, edition);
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
