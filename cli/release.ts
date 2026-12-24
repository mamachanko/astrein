import { hash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { isEditionNumber } from "../rules/daily.ts";
import { checkRelease } from "../rules/edition.ts";

export type Http = (url: string, init?: RequestInit) => Promise<Response>;

export async function downloadEdition(
  repository: string,
  edition: number,
  http: Http = fetch,
) {
  if (!isEditionNumber(edition)) throw new RangeError("Invalid edition");
  const name = `${edition}.json.gz`;
  const url = `https://github.com/${repository}/releases/download/edition-${edition}/${name}`;
  const [download, checksum] = await Promise.all([
    http(url),
    http(`${url}.sha256`),
  ]);
  if (download.status !== 200 || checksum.status !== 200)
    throw new Error(`Cannot download edition ${edition}`);
  const bytes = Buffer.from(await download.arrayBuffer());
  if ((await checksum.text()) !== `${hash("sha256", bytes)}  ${name}\n`)
    throw new Error(`Edition ${edition} checksum mismatch`);
  const data: Record<string, unknown> = JSON.parse(
    gunzipSync(bytes).toString(),
  );
  if (data?.edition !== edition) throw new Error(`Wrong edition in ${name}`);
  checkRelease(data, edition);
  return data;
}
