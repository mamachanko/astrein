import { hash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { drawPuzzle, editionLimitExclusive } from "../../rules/daily.ts";
import { type EditionData, rulesV1 } from "./archive.ts";

export type Http = (url: string, init?: RequestInit) => Promise<Response>;
type Edition = EditionData & { edition: number };

export async function downloadEdition(
  repository: string,
  edition: number,
  http: Http = fetch,
): Promise<Edition> {
  if (
    !Number.isInteger(edition) ||
    edition < 0 ||
    edition >= editionLimitExclusive
  )
    throw new RangeError("Invalid edition");
  const name = `${edition}.json.gz`;
  const url = `https://github.com/${repository}/releases/download/edition-${edition}/${name}`;
  const [download, checksum] = await Promise.all([
    http(url),
    http(`${url}.sha256`),
  ]);
  if (!download.ok || !checksum.ok)
    throw new Error(`Cannot download edition ${edition}`);
  const bytes = Buffer.from(await download.arrayBuffer());
  if ((await checksum.text()) !== `${hash("sha256", bytes)}  ${name}\n`)
    throw new Error(`Edition ${edition} checksum mismatch`);
  const data = JSON.parse(gunzipSync(bytes).toString());
  if (data.edition !== edition) throw new Error(`Wrong edition in ${name}`);
  return data;
}

export function reproduce(data: Edition, date: string) {
  for (const [rule, version] of Object.entries(rulesV1)) {
    if (data[rule as keyof typeof rulesV1] !== version)
      throw new Error(`Unsupported ${rule} rule`);
  }
  const { corpus, ...puzzle } = drawPuzzle(
    { ...data, corpus: new Set(data.corpus) },
    date,
  );
  return puzzle;
}

if (import.meta.main) {
  const [, , number, date] = process.argv;
  if (!/^(0|[1-9]\d*)$/.test(number) || !date)
    throw new Error("Usage: node tools/editions/read.ts EDITION YYYY-MM-DD");
  const data = await downloadEdition("mamachanko/astrein", Number(number));
  console.log(JSON.stringify(reproduce(data, date), null, 2));
}
