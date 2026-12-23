import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("a new visitor can read what Astrein is and when play starts", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page).toHaveTitle("Astrein – Das tägliche Wortspiel");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(
    page.getByRole("heading", { name: "Astrein", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Das tägliche Wortspiel")).toBeVisible();
  await expect(page.getByText(/sieben Buchstaben/i)).toBeVisible();
  await expect(page.getByText(/bald.*spielen/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test("the browser received the expected commit", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('head meta[name="revision"]')).toHaveAttribute(
    "content",
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  );
});

test("HTTP visitors are redirected to HTTPS", async ({ request, baseURL }) => {
  const url = new URL("/", baseURL);
  test.skip(url.protocol !== "https:", "Pages enforces HTTPS");
  url.protocol = "http:";
  const response = await request.get(url.href, {
    maxRedirects: 0,
  });
  expect([301, 308]).toContain(response.status());
  expect(response.headers().location).toBe(`${baseURL}/`);
});

test("visitors can read the word list license and all source notices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page
    .getByText("Quellen der Wortliste", { exact: true })
    .click({ timeout: 3000 });
  await expect(
    page.getByRole("link", { name: "CC BY-SA 4.0" }),
  ).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await expect(
    page.getByRole("link", { name: "OpenThesaurus" }),
  ).toHaveAttribute("href", "https://www.openthesaurus.de/about/download");
  await expect(page.getByText(/Daniel Naber/)).toBeVisible();
  await expect(page.getByText(/Markus Enzenberger/)).toBeVisible();
  await expect(page.getByText(/Loren Brichter/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("link", { name: /Alle Hinweise/ }).click();
  await expect(page.getByText(/Unicode NFC/)).toBeVisible();
});
