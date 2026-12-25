import { defineConfig } from "@playwright/test";

const live = process.env.ASTREIN_LIVE === "1";
const preview = new URL("http://127.0.0.1:4173");
const roundPreview = new URL("http://127.0.0.1:4174");
const roundTests = "**/round*.spec.ts";
const site = {
  name: "site",
  testIgnore: roundTests,
  use: { baseURL: live ? "https://astrein.maxbrauer.com" : preview.origin },
};
const round = {
  name: "round",
  testMatch: [roundTests, "**/icons.spec.ts"],
  use: { baseURL: roundPreview.origin, hasTouch: true },
};

export default defineConfig({
  testDir: "tests/browser",
  projects: live ? [site] : [site, round],
  retries: live ? 2 : 0,
  use: {
    viewport: { width: 320, height: 568 },
  },
  webServer: live
    ? undefined
    : [
        {
          command: `vite preview --host ${preview.hostname} --port ${preview.port} --strictPort`,
          url: preview.origin,
        },
        {
          command: `npm run build:round && vite preview --mode round --host ${roundPreview.hostname} --port ${roundPreview.port} --strictPort`,
          url: roundPreview.origin,
        },
      ],
});
