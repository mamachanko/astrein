import { appendFileSync, readFileSync } from "node:fs";
import manifest from "../../cli/package.json" with { type: "json" };
import type { Http } from "../../cli/release.ts";
import {
  github,
  publicationRun,
  publishDraft,
  releaseFile,
  releases,
  type Run,
} from "../github.ts";

export function decoderRelease(version: string) {
  if (
    typeof version !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
  )
    throw new Error("Expected a stable decoder version");
  return {
    version,
    tag: `decoder-v${version}`,
    filename: `astrein-${version}.tgz`,
  };
}

export function verificationRelease() {
  const deployed = process.env.ASTREIN_DEPLOYED_DECODER;
  return decoderRelease(
    process.env.ASTREIN_RESTORE && deployed ? deployed : manifest.version,
  );
}

const { version, tag, filename } = decoderRelease(manifest.version);

export async function publishDecoder(
  bytes: Buffer,
  run: Run,
  http: Http = fetch,
) {
  const client = github(run, http);
  const existing = (await releases(client)).find(
    (item) => item.tag_name === tag,
  );
  if (!existing) {
    // GitHub ignores target_commitish when a tag already exists.
    const refs: { ref: string }[] = await client.json(
      `git/matching-refs/tags/${tag}`,
    );
    if (refs.some(({ ref }) => ref === `refs/tags/${tag}`))
      throw new Error(`Decoder tag ${tag} already exists without a release`);
  }
  const file = releaseFile(filename, bytes);
  const published = await publishDraft(client, run, existing, {
    tag,
    name: `Astrein decoder ${version}`,
    body: `Decoder SHA-256: ${file.digest}`,
    key: file.digest,
    file,
  });
  if (!published) return;
  return publishedDecoder(run.repository, http, bytes);
}

export async function publishedDecoder(
  repository: string,
  http: Http = fetch,
  expected?: Buffer,
) {
  const { tag, filename } = expected
    ? decoderRelease(version)
    : verificationRelease();
  const url = `https://github.com/${repository}/releases/download/${tag}/${filename}`;
  const [tarball, digest] = await Promise.all([
    http(url),
    http(`${url}.sha256`),
  ]);
  if (tarball.status !== 200 || digest.status !== 200)
    throw new Error(`Cannot download ${tag}`);
  const downloaded = Buffer.from(await tarball.arrayBuffer());
  if ((await digest.text()) !== releaseFile(filename, downloaded).checksum)
    throw new Error("Decoder checksum mismatch");
  if (expected && !downloaded.equals(expected))
    throw new Error(
      `${tag} already contains different bytes. Bump the decoder version.`,
    );
  return url;
}

if (import.meta.main) {
  const run = publicationRun();
  const url = await publishDecoder(
    readFileSync(`dist-decoder/${filename}`),
    run,
  );
  if (url) {
    appendFileSync(run.output, `url=${url}\n`);
    console.log(`Verified ${url}`);
  } else {
    console.log(
      `::notice::Skipping superseded build ${run.sha}. Decoder remains a draft.`,
    );
  }
}
