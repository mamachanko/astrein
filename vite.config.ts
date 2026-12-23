import { execFileSync } from "node:child_process";
import { defineConfig } from "vite";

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
