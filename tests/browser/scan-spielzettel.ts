import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type scanner from "jsqr";

export async function scanSpielzettel(page: Page, src: string, width?: number) {
  await page.addScriptTag({ path: fileURLToPath(import.meta.resolve("jsqr")) });
  return page.evaluate(
    async ({ src, width }) => {
      const png = new Image();
      png.src = src;
      await png.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width ?? png.width;
      canvas.height = Math.round((png.height * canvas.width) / png.width);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Missing test canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(png, 0, 0, canvas.width, canvas.height);
      if (width) {
        const jpeg = new Image();
        jpeg.src = canvas.toDataURL("image/jpeg", 0.85);
        await jpeg.decode();
        ctx.drawImage(jpeg, 0, 0);
      }
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { jsQR } = window as Window &
        typeof globalThis & { jsQR: typeof scanner.default };
      const result = jsQR(pixels.data, pixels.width, pixels.height);
      if (!result)
        throw new Error(`Unreadable Spielzettel at ${canvas.width}px`);
      return result.data;
    },
    { src, width },
  );
}
