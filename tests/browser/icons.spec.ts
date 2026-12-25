import { expect, type Page, test } from "@playwright/test";

test.skip(!!process.env.ASTREIN_RESTORE, "Earlier clients predate the icons");

async function iconPixels(page: Page, src: string, size: number) {
  expect(new URL(src).origin).toBe(new URL(page.url()).origin);
  return page.evaluate(
    async ({ src, size }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const context = new OffscreenCanvas(size, size).getContext("2d");
      if (!context) throw new Error("Missing canvas context");
      context.drawImage(image, 0, 0, size, size);
      const pixels = context.getImageData(0, 0, size, size).data;
      const pixel = (x: number, y: number) =>
        Array.from(context.getImageData(x * size, y * size, 1, 1).data);
      return {
        dimensions: [image.naturalWidth, image.naturalHeight],
        opaque: pixels.every((value, i) => i % 4 !== 3 || value === 255),
        corner: pixel(0, 0),
        muzzle: pixel(0.39, 0.55),
        ear: pixel(0.67, 0.5),
      };
    },
    { src, size },
  );
}

test("the tab uses Roswitha’s transparent header portrait at 16 pixels", async ({
  page,
}) => {
  await page.goto("/");
  const icon = page.locator('head link[rel~="icon"]');
  await expect(icon).toHaveAttribute("type", "image/svg+xml");
  const src = await icon.evaluate((link: HTMLLinkElement) => link.href);
  const portrait = page.getByRole("img", { name: "Roswitha" });
  expect(src).toBe(
    await portrait.evaluate((image: HTMLImageElement) => image.src),
  );
  const pixels = await iconPixels(page, src, 16);
  expect(pixels.corner[3]).toBe(0);
  expect(pixels.ear[3]).toBe(255);
});

async function expectPhoneIcon(page: Page, src: string, size: number) {
  expect(await iconPixels(page, src, size)).toEqual({
    dimensions: [size, size],
    opaque: true,
    corner: [226, 231, 250, 255],
    muzzle: [218, 137, 67, 255],
    ear: [91, 56, 41, 255],
  });
}

test("the Apple touch icon shows Roswitha on lavender", async ({ page }) => {
  await page.goto("/");
  const apple = page.locator('head link[rel="apple-touch-icon"]');
  await expect(apple).toHaveAttribute("sizes", "180x180");
  await expectPhoneIcon(
    page,
    await apple.evaluate((link: HTMLLinkElement) => link.href),
    180,
  );
});

test("Android offers Roswitha on lavender and opens the game in the browser", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.locator('head link[rel="manifest"]');
  await expect(link).toHaveAttribute("href", /.+/);
  const url = await link.evaluate((link: HTMLLinkElement) => link.href);
  expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  const manifest = await page.evaluate(
    async (url) => (await fetch(url)).json(),
    url,
  );
  expect(manifest.name).toBe("Astrein");
  expect(manifest.display).toBe("browser");
  expect(new URL(manifest.start_url, url).href).toBe(page.url());
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: "192x192" }),
      expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
    ]),
  );
  for (const { src, sizes, type } of manifest.icons) {
    expect(type).toBe("image/png");
    const size = parseInt(sizes, 10);
    expect(sizes).toBe(`${size}x${size}`);
    await expectPhoneIcon(page, new URL(src, url).href, size);
  }
});
