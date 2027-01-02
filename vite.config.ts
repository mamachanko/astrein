import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { verifiedGame, writeManifest } from "./tools/site.ts";

function git(...args: string[]) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function versionLine(commit: string) {
  const short = commit.slice(0, 7);
  if (process.env.ASTREIN_ROLLOUT !== "1") return `Testversion · ${short}`;
  if (git("rev-parse", "--is-shallow-repository") === "true")
    throw new Error(
      "A rollout needs the full Git history to count its version. Run git fetch --unshallow.",
    );
  const number = git("rev-list", "--count", "--first-parent", commit);
  return `Version ${number} · ${short}`;
}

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
  transformIndexHtml(_html, { bundle }) {
    if (!bundle) throw new Error("Missing output bundle");
    const assets = Object.keys(bundle)
      .filter((path) => path.startsWith("assets/"))
      .sort();
    return [
      {
        tag: "meta",
        attrs: { name: "offline-assets", content: assets.join(" ") },
      },
    ];
  },
  writeBundle({ dir }) {
    if (!dir) throw new Error("Missing output directory");
    writeManifest(dir);
  },
};

export default defineConfig(({ mode, command }) => {
  const round = mode === "round";
  return {
    root: "web",
    publicDir: false,
    appType: "mpa",
    base: "./",
    // The page and its worker read the same offline game.
    define: {
      "import.meta.env.CACHE": JSON.stringify(
        round ? "astrein-rehearsal-v1" : "astrein-game-v2",
      ),
    },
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
        name: "game-data",
        configureServer(server) {
          const game = verifiedGame();
          server.middlewares.use("/game.json", (_request, response) => {
            response.setHeader("Content-Type", "application/json");
            response.end(game);
          });
        },
        buildStart() {
          if (command !== "build") return;
          this.emitFile({
            type: "asset",
            fileName: "game.json",
            source: verifiedGame(),
          });
        },
      },
      offline,
      {
        name: "revision",
        transformIndexHtml(html) {
          const commit = git("rev-parse", "HEAD");
          return {
            html: html.replaceAll("%VERSION%", versionLine(commit)),
            tags: [
              { tag: "meta", attrs: { name: "revision", content: commit } },
            ],
          };
        },
      },
    ],
  };
});
