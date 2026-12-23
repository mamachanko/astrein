import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const workerFile = "offline-worker.js";
const offline: Plugin = {
  name: "daily-offline",
  apply: "build",
  enforce: "post",
  buildStart() {
    this.emitFile({
      type: "chunk",
      id: resolve("web/round/offline-worker.ts"),
      fileName: workerFile,
    });
  },
  generateBundle(_, bundle) {
    const worker = bundle[workerFile];
    if (worker.type !== "chunk") throw new Error("Missing offline worker");
    const files: Record<string, string> = {};
    for (const file of Object.values(bundle)) {
      if (file.fileName === workerFile) continue;
      const bytes = file.type === "chunk" ? file.code : file.source;
      files[file.fileName] =
        `sha256-${createHash("sha256").update(bytes).digest("base64")}`;
    }
    const manifest = JSON.stringify(files);
    const build = createHash("sha256").update(manifest).digest("hex");
    worker.code = `const files = ${manifest};
const cacheName = "astrein-round-${build}";
${worker.code}`;
  },
};

export default defineConfig(({ mode }) => {
  const round = mode === "round";
  return {
    root: round ? "web/round" : "web",
    appType: "mpa",
    publicDir: false,
    base: "./",
    build: {
      outDir: round ? "../../dist-round" : "../dist",
      emptyOutDir: true,
    },
    plugins: [
      round && offline,
      {
        name: "revision",
        transformIndexHtml() {
          const commit = execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
          }).trim();
          return [
            { tag: "meta", attrs: { name: "revision", content: commit } },
          ];
        },
      },
    ],
  };
});
