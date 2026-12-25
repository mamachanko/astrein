import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { localFiles, writeManifest } from "./tools/editions/site.ts";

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
  writeBundle({ dir }) {
    if (!dir) throw new Error("Missing output directory");
    writeManifest(dir);
  },
};

export default defineConfig(({ mode }) => {
  const round = mode === "round";
  return {
    root: "web",
    publicDir: false,
    appType: "mpa",
    base: "./",
    preview: { port: round ? 4174 : 4173 },
    build: {
      outDir: round ? "../dist-round" : "../dist",
      emptyOutDir: true,
    },
    plugins: [
      {
        name: "manifest-icons",
        apply: "build",
        generateBundle(_, bundle) {
          if (!Object.keys(bundle).some((path) => path.endsWith(".webmanifest")))
            return;
          // Vite follows links in HTML but not the relative URLs in the manifest.
          for (const variant of ["192", "512", "maskable"]) {
            const name = `roswitha-${variant}.png`;
            this.emitFile({
              type: "asset",
              fileName: `assets/${name}`,
              source: readFileSync(`web/icons/${name}`),
            });
          }
        },
      },
      !round && {
        name: "site-editions",
        configureServer(server) {
          const files: Record<string, string> = localFiles();
          server.middlewares.use((request, response, next) => {
            const path = request.url?.slice(1) ?? "";
            if (!Object.hasOwn(files, path)) return next();
            response.setHeader("Content-Type", "application/json");
            response.end(files[path]);
          });
        },
      },
      !round && {
        name: "site-files",
        apply: "build",
        buildStart() {
          for (const [fileName, source] of Object.entries(localFiles()))
            this.emitFile({ type: "asset", fileName, source });
        },
      },
      offline,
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
