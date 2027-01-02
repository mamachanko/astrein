import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { TestContext } from "node:test";
import { gzipSync } from "node:zlib";
import { fixture } from "./corpus-fixture.ts";

const compare = resolve("tools/corpus/compare.ts");
const generate = resolve("tools/corpus/evidence.ts");
const digest = (data: string | Buffer) => hash("sha256", data);

export function withEvidence(
  corpus: Pick<ReturnType<typeof fixture>, "cwd" | "write">,
  morphology: string,
  entries: unknown[] = [],
) {
  const { cwd } = corpus;
  writeFileSync(join(cwd, "DE_morph_dict.txt"), morphology);
  execFileSync("zip", ["-q", "morf_dict.zip", "DE_morph_dict.txt"], { cwd });
  const wiki = gzipSync(
    entries.map((entry) => JSON.stringify(entry)).join("\n"),
  );
  writeFileSync(join(cwd, "de.jsonl.gz"), wiki);
  const pins = {
    morphologyZipSha256: digest(readFileSync(join(cwd, "morf_dict.zip"))),
    morphologySha256: digest(morphology),
    wiktionarySha256: digest(wiki),
  };
  corpus.write("linguistic.json", JSON.stringify(pins));
  const result = spawnSync(process.execPath, [generate, ".", "evidence.gz"], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  corpus.write(
    "linguistic.json",
    JSON.stringify({ ...pins, evidenceSha256: result.stdout.trim() }),
  );
  function run(...args: string[]) {
    return spawnSync(
      process.execPath,
      [
        "--permission",
        "--allow-fs-read=*",
        compare,
        "--evidence",
        "evidence.gz",
        ...args,
      ],
      {
        cwd,
        encoding: "utf8",
        env: { ...process.env, FORCE_COLOR: undefined },
      },
    );
  }
  function report(...args: string[]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    return JSON.parse(result.stdout);
  }
  function prepareSelection() {
    corpus.write("selection.json", JSON.stringify(report().inclusiveSelection));
    execFileSync(
      process.execPath,
      [resolve("tools/corpus/select.ts"), "evidence.gz"],
      { cwd, stdio: "pipe" },
    );
  }
  return { cwd, run, report, prepareSelection };
}

export function familyEvidence(
  t: TestContext,
  sources: Record<string, string[]>,
  morphology = "",
  wiki: unknown[] = [],
) {
  const [[first, words], ...others] = Object.entries(sources);
  const corpus = fixture(t, words.join("\n"), first);
  for (const [source, forms] of others)
    corpus.addSource(source, forms.join("\n"));
  corpus.refresh();
  corpus.write("familiarity.txt", "");
  corpus.write(
    "eligibility.json",
    JSON.stringify({
      minimumCommonPoints: 160,
      minimumVeryCommonShortWords: 5,
      familiaritySha256: digest(""),
    }),
  );
  const { report } = withEvidence(corpus, morphology, wiki);
  return { report, lookup: (word: string) => report("--lookup", word).lookup };
}
