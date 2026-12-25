import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { verifiedGame, writeManifest } from "./tools/site.ts";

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
    appType: "mpa",
    publicDir: false,
    base: "./",
    preview: { port: round ? 4174 : 4173 },
    build: {
      outDir: round ? "../dist-round" : "../dist",
      emptyOutDir: true,
    },
    plugins: [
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
