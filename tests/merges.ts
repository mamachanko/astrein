import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

export function history(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "astrein-merges-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "corpus"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "--quiet");
  const change = (file: string, text: string, instant: string) => {
    writeFileSync(join(cwd, file), text);
    git("add", file);
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Astrein",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-qm",
        "Merge",
        "--no-gpg-sign",
      ],
      {
        cwd,
        env: {
          ...process.env,
          GIT_AUTHOR_DATE: "2026-03-20T12:00:00Z",
          GIT_COMMITTER_DATE: instant,
        },
      },
    );
    return git("rev-parse", "HEAD");
  };
  return { cwd, change };
}
