import { globSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { hasNoindex } from "../indexing.ts";

test("crawlers can fetch each noindex page directly", async ({ request }) => {
  const robots = await request.get("/robots.txt", { maxRedirects: 0 });
  expect(robots.status()).toBe(404);

  const pages = globSync("**/*.html", { cwd: "dist" });
  expect(pages).toContain("index.html");
  for (const page of ["", ...pages]) {
    const response = await request.get(`/${page}`, { maxRedirects: 0 });
    expect(response.status(), page).toBe(200);
    expect(response.headers()["content-type"], page).toContain("text/html");
    expect(hasNoindex(await response.text()), page).toBe(true);
  }
});
