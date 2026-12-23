import { expect, test } from "@playwright/test";
import robotsParser from "robots-parser";
import { hasNoindex } from "../indexing.ts";
import { builtPages } from "../pages.ts";

test("crawlers can fetch each noindex page directly", async ({ request }) => {
  const robots = await request.get("/robots.txt", { maxRedirects: 0 });
  expect([200, 404]).toContain(robots.status());
  const rules = robotsParser(
    robots.url(),
    robots.ok() ? await robots.text() : "",
  );

  for (const page of ["/", ...builtPages().map((file) => `/${file}`)]) {
    const response = await request.get(page, { maxRedirects: 0 });
    expect(response.status(), page).toBe(200);
    expect(response.headers()["content-type"], page).toContain("text/html");
    expect(rules.isAllowed(response.url(), "*"), page).toBe(true);
    expect(hasNoindex(await response.text()), page).toBe(true);
  }
});
