import { downloadEdition, type Http } from "../../cli/release.ts";
import { drawPuzzle } from "../../rules/daily.ts";
import { type Release, rulesV1 } from "../../rules/edition.ts";

export { downloadEdition, type Http };

export function reproduce(data: Release, date: string) {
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
