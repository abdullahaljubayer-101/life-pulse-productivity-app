import { expect, test } from "@playwright/test";
import { savedAs } from "../people.ts";

test.use({ storageState: savedAs.visitor });

test("a phone has the bottom bar, and To-dos holds calendar, projects and habits", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("link", { name: "Open Life Pulse" }).click();

  const bar = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByRole("link")).toHaveText(["Home", "To-dos", "", "Groups", "Money"]);
  await expect(bar.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await bar.getByRole("link", { name: "To-dos" }).click();
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Habits" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Habits" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "To-dos" })).toHaveAttribute("aria-current", "page");

  await bar.getByRole("link", { name: "Add" }).click();
  await page.getByRole("link", { name: "Income or spending" }).click();
  await expect(page).toHaveURL("/money/new");
});

for (const width of [768, 1280]) {
  test(`at ${width} px there is a side menu with every part`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/home");
    const menu = page.getByRole("navigation", { name: "Main" });
    await page.getByRole("main").getByRole("link", { name: "Add new" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Add" })).toBeVisible();
    await expect(menu.getByRole("link")).toHaveText(["Home", "To-dos", "Calendar", "Projects", "Habits", /^Groups.*2 new messages$/, "Money", "Search"]);
    await menu.getByRole("link", { name: "Calendar" }).click();
    await expect(page).toHaveURL("/calendar");
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Views" })).toBeHidden();
  });
}

test("the keyboard reaches the content without going through the menu", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari only stops at links after a change in its settings");
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").locator("a, button").first()).toBeFocused();
});
