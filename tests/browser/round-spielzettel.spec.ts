import { gunzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { sampleSpielzettel } from "../spielzettel.ts";
import { button, submit } from "./play-round.ts";
import { scanSpielzettel } from "./scan-spielzettel.ts";

test("the finished rehearsal PNG scans at full size and as a chat preview", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?spielzettel");
  for (const word of sampleSpielzettel.answers) await submit(page, word);
  await button(page, "Ergebnis teilen").tap();
  const image = page.getByRole("img", {
    name: "Astrein, 30.03.2026, 80 Punkte, 12 Wörter, 1 Isogramm",
  });
  await expect(image).toBeVisible();
  const src = await image.evaluate((img: HTMLImageElement) => img.src);
  expect(
    await page.evaluate(
      async (src) => (await fetch(src)).blob().then((b) => b.type),
      src,
    ),
  ).toBe("image/png");
  const link = await scanSpielzettel(page, src);
  expect(link.split("#")[0]).toBe(new URL("/?runde=1", page.url()).href);
  const bytes = Buffer.from(new URL(link).hash.slice(3), "base64url");
  expect(JSON.parse(gunzipSync(bytes).toString())).toEqual({
    ...sampleSpielzettel,
    details: null,
  });
  for (const width of [390, 320]) {
    expect(await scanSpielzettel(page, src, width)).toEqual(link);
  }
});
