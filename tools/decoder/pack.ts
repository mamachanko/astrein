import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";

const directory = mkdtempSync(join(tmpdir(), "astrein-pack-"));
const destination = resolve(process.argv[2] ?? "dist-decoder");
try {
  await build({
    configFile: false,
    publicDir: false,
    envDir: false,
    build: {
      ssr: "cli/astrein.ts",
      outDir: directory,
      emptyOutDir: false,
      target: "node24",
      rolldownOptions: {
        output: { banner: "#!/usr/bin/env node" },
      },
    },
  });
  for (const file of ["package.json", "README.md"])
    copyFileSync(`cli/${file}`, join(directory, file));
  copyFileSync("LICENSE", join(directory, "LICENSE"));
  mkdirSync(destination, { recursive: true });
  execFileSync(
    "npm",
    ["pack", "--ignore-scripts", "--pack-destination", destination],
    {
      cwd: directory,
      env: { ...process.env, npm_config_cache: join(directory, ".npm") },
      stdio: "inherit",
    },
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
