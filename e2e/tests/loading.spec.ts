import { expect, test, type Page } from "@playwright/test";
import { savedAs } from "../people.ts";

const calendarFile = "**/assets/calendar-page-*.js";

/** How often the whole app was loaded. */
function countLoads(page: Page) {
  const loads = { count: 0 };
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads.count += 1;
  });
  return loads;
}

async function openTodos(page: Page) {
  await page.goto("/todos");
  await expect(page.getByRole("heading", { level: 1, name: "To-dos" })).toBeVisible();
}
const goToCalendar = (page: Page) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Calendar" }).click();

test("the first visit loads no file of another page", async ({ page }) => {
  const files: string[] = [];
  page.on("request", (request) => files.push(new URL(request.url()).pathname));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();
  const scripts = files.filter((path) => path.startsWith("/assets/") && path.endsWith(".js"));
  expect(scripts.some((path) => path.includes("/index-"))).toBe(true);
  expect(scripts.filter((path) => /-(page|frame|form)-/.test(path))).toEqual([]);
});

test.describe("the file of the next page", () => {
  test.use({ storageState: savedAs.visitor });

  test("can take long, and the page before stays with a sign that something is going on", async ({ page }) => {
    let letGo = () => {};
    const isFree = new Promise<void>((resolve) => (letGo = resolve));
    await page.route(calendarFile, async (route) => {
      await isFree;
      await route.continue();
    });
    await openTodos(page);
    await goToCalendar(page);
    await expect(page.getByRole("status").filter({ hasText: "Loading" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "To-dos" })).toBeVisible();
    letGo();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Loading" })).toHaveCount(0);
  });

  test("is gone after a new version went live, and one new load brings that version", async ({ page }) => {
    const loads = countLoads(page);
    await page.route(calendarFile, (route) => (loads.count < 2 ? route.fulfill({ status: 404, body: "Not found" }) : route.continue()));
    await openTodos(page);
    await goToCalendar(page);
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page).toHaveURL("/calendar");
    expect(loads.count).toBe(2);
  });

  test("never comes, and the page is not loaded again and again", async ({ page }) => {
    const loads = countLoads(page);
    await page.route(calendarFile, (route) => route.fulfill({ status: 404, body: "Not found" }));
    await openTodos(page);
    await goToCalendar(page);
    await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(loads.count).toBe(2);
  });

  test("does not come without internet, and the app says so until it is back", async ({ page, context }) => {
    const loads = countLoads(page);
    await openTodos(page);
    await context.setOffline(true);
    await goToCalendar(page);
    await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
    expect(loads.count).toBe(1);
    await context.setOffline(false);
    await page.getByRole("button", { name: "Load the page again" }).click();
    await expect(page.getByRole("table")).toBeVisible();
  });
});
