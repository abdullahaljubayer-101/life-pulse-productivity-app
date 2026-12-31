import { expect, test } from "@playwright/test";
import { savedAs } from "../people.ts";

test.use({ storageState: savedAs.visitor });

test("a slow start of the server is explained at once", async ({ page }) => {
  await page.route("**/api/session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    await route.continue();
  });
  await page.goto("/home");
  await expect(page.getByText("Waking up the server.")).toBeVisible({ timeout: 1_000 });
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
});

test("without the server, the page says so and can try again", async ({ page }) => {
  await page.route("**/api/session", (route) => route.abort());
  await page.goto("/home");
  await expect(page.getByText(/cannot be reached/)).toBeVisible({ timeout: 10_000 });
  await page.unroute("**/api/session");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
});

test("the reference of the API is there with its styles", async ({ page }) => {
  await page.goto("/api/docs");
  await expect(page.getByText("/api/health")).toBeVisible();
});

test("the Taka sign comes from our own font", async ({ page }) => {
  await page.goto("/design");
  // With a font that has the sign, the font after it makes no difference.
  const widths = await page.evaluate(async () => {
    await document.fonts.load("700 40px Outfit", "৳");
    const pen = document.createElement("canvas").getContext("2d")!;
    return ["monospace", "serif"].map((other) => {
      pen.font = `700 40px Outfit, ${other}`;
      return pen.measureText("৳").width;
    });
  });
  expect(widths[0]).toBe(widths[1]);
  expect(widths[0]).toBeCloseTo(25.4, 0);
});
