import { hash } from "node:crypto";

export type Http = (url: string, init?: RequestInit) => Promise<Response>;
export type Run = { repository: string; token: string; sha: string };
export function publicationRun() {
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
    throw new Error("Publish releases only from a main branch run");
  if (!repository || !sha || !output || !token)
    throw new Error("Missing GitHub Actions environment");

  return { repository, sha, token, output };
}

type Asset = {
  label: string;
  id: number;
  name: string;
  state: string;
  digest: string;
};
export type Release = {
  id: number;
  tag_name: string;
  body: string;
  assets: Asset[];
  draft: boolean;
  immutable: boolean;
};

export function github({ repository, token }: Run, http: Http) {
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

export type Client = ReturnType<typeof github>;

export async function releases(client: Client) {
  const result: Release[] = [];
  for (let page = 1; ; page++) {
    const items: Release[] = await client.json(
      `releases?per_page=100&page=${page}`,
    );
    result.push(...items);
    if (items.length < 100) return result;
  }
}

export function releaseFile(filename: string, bytes: Buffer) {
  const digest = hash("sha256", bytes);
  return { filename, bytes, digest, checksum: `${digest}  ${filename}\n` };
}

export async function publishDraft(
  client: Client,
  run: Run,
  existing: Release | undefined,
  {
    tag,
    name,
    body,
    key,
    file,
  }: {
    tag: string;
    name: string;
    body: string;
    key: string;
    file: ReturnType<typeof releaseFile>;
  },
) {
  const release: Release =
    existing ??
    (await client.json("releases", "POST", {
      tag_name: tag,
      target_commitish: run.sha,
      name,
      body,
      draft: true,
    }));
  if (release.draft) {
    const files = new Map([
      [file.filename, file.bytes],
      [`${file.filename}.sha256`, Buffer.from(file.checksum)],
    ]);
    if (
      release.tag_name !== tag ||
      release.body !== body ||
      release.assets.some((asset) => !files.has(asset.name))
    )
      throw new Error(`Unexpected draft for ${tag}`);
    for (const [filename, expected] of files) {
      const previous = release.assets.find((file) => file.name === filename);
      if (previous?.state === "starter")
        await client.discardStarter(previous.id);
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
    const head = await client.json("commits/main");
    if (head.sha !== run.sha) return;
    await client.json(`releases/${release.id}`, "PATCH", {
      draft: false,
      make_latest: "false",
    });
  }

  return immutableRelease(client, tag);
}

export async function immutableRelease(client: Client, tag: string) {
  const published: Release = await client.json(`releases/tags/${tag}`);
  if (
    published.tag_name !== tag ||
    published.draft ||
    published.immutable !== true
  )
    throw new Error(`Expected an immutable published release for ${tag}`);
  return published;
}
