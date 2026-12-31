import { readFileSync } from "node:fs";
import { exportSchema } from "@life-pulse/shared";
import { expect, test, type Page } from "@playwright/test";

async function tryDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /, Nadia$/ })).toBeVisible();
}

/** A real photo file, made by the browser itself. */
async function photoOf(page: Page, colour: string): Promise<Buffer> {
  const picture = await page.evaluate((fill) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1600, height: 1200 });
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = fill;
    pen.fillRect(0, 0, 1600, 1200);
    return canvas.toDataURL("image/png");
  }, colour);
  return Buffer.from(picture.split(",")[1]!, "base64");
}

test("two visitors have a demo of their own, with a photo, a theme and all settings", async ({ page, browser }) => {
  await tryDemo(page);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await tryDemo(otherPage);

  await page.goto("/settings");
  await page.getByLabel("Photo", { exact: true }).setInputFiles({
    name: "me.png",
    mimeType: "image/png",
    buffer: await photoOf(page, "#cc0000"),
  });
  await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
  const photo = page.getByRole("main").locator("img");
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(512);

  await page.getByLabel("Photo", { exact: true }).setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from("no photo") });
  await expect(page.getByRole("alert")).toHaveText("This file cannot be used. Please choose a JPEG, PNG or WebP photo.");

  await page.getByText("Dark", { exact: true }).click();
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByLabel("Time zone").selectOption({ label: "Dublin" });
  await expect(page.getByText(/^In Dublin it is/)).toBeVisible();
  await expect(page.getByText("Saved.")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^life-pulse-\d{4}-\d\d-\d\d\.json$/);
  const data = exportSchema.parse(JSON.parse(readFileSync(await file.path(), "utf8")));
  expect(data).toMatchObject({ profile: { name: "Nadia", theme: "dark", currency: "EUR", timeZone: "Europe/Dublin" } });
  expect(data.photo?.type).toBe("image/webp");

  // The dark theme is there before the page is drawn, also when the device likes it light.
  await page.reload({ waitUntil: "commit" });
  await page.waitForFunction(() => document.body !== null);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"))).toBe("#121016");

  await otherPage.goto("/settings");
  await expect(otherPage.getByRole("button", { name: "Add a photo" })).toBeVisible();
  await expect(otherPage.getByLabel("Currency")).toHaveValue("BDT");
  await other.close();
});

test("settings that are changed quickly all stay, also when the first one takes the longest", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/settings");
  let wait = 600;
  await page.route("**/api/me", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, (wait = wait / 2)));
    await route.continue();
  });
  const colour = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
  await page.getByText("Dark", { exact: true }).click();
  await page.getByText("Light", { exact: true }).click();
  await page.getByText("Dark", { exact: true }).click();
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByLabel("Time zone").selectOption({ label: "Dublin" });
  // It shows at once, long before the first answer.
  expect(await colour()).toBe("#121016");
  await expect(page.getByText("Saved.")).toBeVisible();

  for (const isNewVisit of [false, true]) {
    if (isNewVisit) await page.reload();
    await expect(page.getByLabel("Currency")).toHaveValue("EUR");
    await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Dublin");
    expect([await colour(), await page.evaluate(() => localStorage.getItem("theme"))]).toEqual(["#121016", "dark"]);
  }
});

test("a visitor comes back to the same demo, leaves it, and gets a new one", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/settings");
  await page.getByLabel("Name").fill("Nadia Two");
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Open Life Pulse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /, Nadia Two$/ })).toBeVisible();
  await page.getByRole("complementary", { name: "Demo" }).getByRole("button", { name: "Leave the demo" }).click();
  await expect(page.getByText("You have left the demo. Its data is deleted.")).toBeVisible();
  await tryDemo(page);
});
