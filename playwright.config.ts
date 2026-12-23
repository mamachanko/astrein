import { defineConfig } from "@playwright/test";

const live = process.env.ASTREIN_LIVE === "1";
const preview = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "tests/browser",
  retries: live ? 2 : 0,
  use: {
    baseURL: live ? "https://astrein.maxbrauer.com" : preview,
    viewport: { width: 320, height: 568 },
  },
  webServer: live
    ? undefined
    : {
        command: "vite preview --host 127.0.0.1 --port 4173 --strictPort",
        url: preview,
      },
});
