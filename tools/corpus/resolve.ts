import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Eligibility } from "../../rules/daily.ts";
import type { Credit } from "../../rules/game-data.ts";
import { readInputs } from "./inputs.ts";

export type ResolvedCorpus = Readonly<{
  inputs: Readonly<{
    corpusSha256: string;
    creditsSha256: string;
    familiaritySha256: string;
  }>;
  spellings: ReadonlySet<string>;
  eligibility: Eligibility;
  credits: Readonly<Record<string, Credit>>;
  notices: string;
}>;

type Settings = Eligibility["settings"] & {
  familiaritySha256: string;
};

export function eligibility(settings: Settings, snapshot: string) {
  for (const minimum of [
    settings?.minimumCommonPoints,
    settings?.minimumVeryCommonShortWords,
  ]) {
    if (!Number.isSafeInteger(minimum) || minimum < 0)
      throw new Error("Eligibility minimums must be nonnegative integers");
  }
  if (hash("sha256", snapshot) !== settings.familiaritySha256)
    throw new Error("Word frequency snapshot checksum mismatch");
  const common = new Set<string>();
  const veryCommonShort = new Set<string>();
  for (const line of snapshot.trimEnd().split("\n")) {
    const marked = line.startsWith("+");
    const word = marked ? line.slice(1) : line;
    common.add(word);
    if (marked) veryCommonShort.add(word);
  }
  const { minimumCommonPoints, minimumVeryCommonShortWords } = settings;
  return {
    settings: { minimumCommonPoints, minimumVeryCommonShortWords },
    common,
    veryCommonShort,
  };
}

export class CorpusInputError extends Error {}

export function verify<T>(label: string, read: () => T): T {
  try {
    return read();
  } catch (cause) {
    throw new CorpusInputError(`Cannot verify ${label}.`, { cause });
  }
}

export function resolveCorpus(
  onForm?: Parameters<typeof readInputs>[0],
): ResolvedCorpus {
  const { words, generated, sources, attribution } = verify(
    "corpus sources and additions",
    () => readInputs(onForm),
  );
  for (const [file, expected] of [
    ["corpus/generated.json", generated],
    ["corpus/CREDITS.txt", attribution],
  ]) {
    verify(file, () => {
      if (readFileSync(file, "utf8") !== expected)
        throw new Error("Stale snapshot");
    });
  }
  const { selection, familiaritySha256 } = verify(
    "familiarity and eligibility settings",
    () => {
      const settings: Settings = JSON.parse(
        readFileSync("corpus/eligibility.json", "utf8"),
      );
      return {
        selection: eligibility(
          settings,
          readFileSync("corpus/familiarity.txt", "utf8"),
        ),
        familiaritySha256: settings.familiaritySha256,
      };
    },
  );
  return {
    inputs: {
      corpusSha256: hash("sha256", generated),
      creditsSha256: hash("sha256", attribution),
      familiaritySha256,
    },
    spellings: new Set(words),
    eligibility: selection,
    credits: sources,
    notices: attribution,
  };
}
