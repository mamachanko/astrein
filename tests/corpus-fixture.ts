import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { gzipSync } from "node:zlib";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { TestContext } from "node:test";

const command = resolve("tools/corpus/refresh.ts");

export function fixture(
  t: TestContext,
  example: string,
  upstream = "example.txt",
) {
  const cwd = mkdtempSync(join(tmpdir(), "astrein-corpus-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const corpus = join(cwd, "corpus");
  mkdirSync(corpus);
  mkdirSync(join(corpus, "inputs"));
  const sources: Record<string, object> = {};
  function addSource(source: string, input: string) {
    writeFileSync(join(corpus, "inputs", `${source}.gz`), gzipSync(input));
    sources[source] = {
      name: "Example",
      notice: "Written for this test",
      url: "https://example.org/",
      sha256: hash("sha256", input),
    };
    writeFileSync(join(corpus, "sources.json"), JSON.stringify(sources));
  }
  function write(source: string, input: string) {
    if (source === upstream) addSource(source, input);
    else writeFileSync(join(corpus, source), input);
  }
  write(upstream, example);
  writeFileSync(join(corpus, "additions.txt"), "");
  const output = () => readFileSync(join(corpus, "generated.json"), "utf8");
  const check = () =>
    spawnSync(process.execPath, [command, "--check"], {
      cwd,
      encoding: "utf8",
    });
  return {
    cwd,
    write,
    addSource,
    refresh: () =>
      execFileSync(process.execPath, [command], {
        cwd,
        encoding: "utf8",
        stdio: "pipe",
      }),
    output,
    words: () => JSON.parse(output()).words,
    check,
    assertCheckFails(diagnostic: RegExp, expectedOutput: string) {
      const result = check();
      assert.equal(result.status, 1);
      assert.match(result.stderr, diagnostic);
      assert.equal(output(), expectedOutput);
    },
  };
}
