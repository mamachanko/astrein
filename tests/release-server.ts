import { hash } from "node:crypto";

type Asset = {
  label: string | null;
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

// An in-memory GitHub endpoint. API calls require credentials. Permanent
// downloads must work without them and cannot see drafts.
export class ReleaseServer {
  main = "a".repeat(40);
  releases: Release[] = [];
  files = new Map<number, Buffer>();
  tags = new Map<string, string>();

  fetch = async (input: string, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(input);
    const auth = request.headers.get("authorization");
    if (url.host === "github.com" && request.method === "GET" && !auth) {
      const [, tag, name] =
        url.pathname.match(
          /^\/owner\/game\/releases\/download\/([^/]+)\/([^/]+)$/,
        ) ?? [];
      const release = this.releases.find(
        (item) => item.tag_name === tag && !item.draft,
      );
      const asset = release?.assets.find((file) => file.name === name);
      if (asset)
        return new Response(new Uint8Array(this.files.get(asset.id) ?? []));
      return new Response(null, { status: 404 });
    }
    if (
      auth !== "Bearer test" ||
      !url.pathname.startsWith("/repos/owner/game/")
    ) {
      return new Response(null, { status: 401 });
    }
    const path = url.pathname.slice("/repos/owner/game/".length);
    if (url.host === "api.github.com") {
      if (request.method === "GET" && path === "commits/main")
        return Response.json({ sha: this.main });
      if (
        request.method === "GET" &&
        path.startsWith("git/matching-refs/tags/")
      ) {
        const prefix = path.replace("git/matching-refs/", "refs/");
        return Response.json(
          Array.from(this.tags, ([ref, sha]) => ({
            ref,
            object: { sha },
          })).filter(({ ref }) => ref.startsWith(prefix)),
        );
      }
      if (request.method === "POST" && path === "git/refs") {
        const { ref, sha } = await request.json();
        if (this.tags.has(ref)) return new Response(null, { status: 422 });
        this.tags.set(ref, sha);
        return Response.json({ ref, object: { sha } }, { status: 201 });
      }
      if (request.method === "GET" && path === "releases") {
        const page = Number(url.searchParams.get("page") ?? 1);
        return Response.json(this.releases.slice((page - 1) * 100, page * 100));
      }
      if (request.method === "POST" && path === "releases") {
        const release = {
          ...(await request.json()),
          id: this.releases.length + 1,
          immutable: false,
          assets: [],
        };
        if (!release.draft) throw new Error("Missing draft");
        this.releases.push(release);
        return Response.json(release, { status: 201 });
      }
      if (request.method === "DELETE" && path.startsWith("releases/assets/")) {
        const id = Number(path.split("/").at(-1));
        const draft = this.releases.find(
          (item) =>
            item.draft &&
            item.assets.some(
              (file) => file.id === id && file.state === "starter",
            ),
        );
        if (!draft)
          throw new Error("Cannot discard an uploaded or published asset");
        draft.assets = draft.assets.filter((file) => file.id !== id);
        return new Response(null, { status: 204 });
      }
      if (
        request.method === "GET" &&
        path.startsWith("releases/assets/") &&
        request.headers.get("accept") === "application/octet-stream"
      ) {
        return new Response(
          new Uint8Array(this.files.get(Number(path.split("/").at(-1))) ?? []),
        );
      }
      const release = this.releases.find(
        (item) =>
          path === `releases/${item.id}` ||
          path === `releases/tags/${item.tag_name}`,
      );
      if (release && request.method === "PATCH" && release.draft) {
        release.draft = (await request.json()).draft;
        release.immutable = !release.draft;
        return Response.json(release);
      }
      if (release && request.method === "GET") return Response.json(release);
    }
    if (url.host === "uploads.github.com" && request.method === "POST") {
      const release = this.releases.find(
        (item) => path === `releases/${item.id}/assets` && item.draft,
      );
      const name = url.searchParams.get("name");
      if (release && name) {
        if (release.assets.some((asset) => asset.name === name))
          return new Response(null, { status: 422 });
        const bytes = Buffer.from(await request.arrayBuffer());
        const id = this.files.size + 1;
        const asset = {
          id,
          name,
          label: url.searchParams.get("label"),
          state: "uploaded",
          digest: `sha256:${hash("sha256", bytes)}`,
        };
        this.files.set(id, bytes);
        release.assets.push(asset);
        return Response.json(asset, { status: 201 });
      }
    }
    throw new Error(`Unexpected ${request.method} ${input}`);
  };
}
