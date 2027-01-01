import { moneyText } from "@life-pulse/shared";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { makeAccount, password } from "../people.ts";

async function tryDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /, Nadia$/ })).toBeVisible();
}
const habit = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** What is left to spend, in poisha. It is another number on each day of a month, because the samples come on their days. */
async function leftToSpend(page: Page): Promise<number> {
  const { money } = (await (await page.request.get("/api/home")).json()) as { money: { budget: number; spent: number } };
  return money.budget - money.spent;
}
const taka = (amount: number) => moneyText(amount, "BDT");

/** The same person in a browser of its own. */
async function secondDevice(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /, Tisha$/ })).toBeVisible();
  return page;
}

test("Home shows what is in the parts of the app, and changes with them", async ({ page }) => {
  await tryDemo(page);
  const main = page.getByRole("main");
  const left = await leftToSpend(page);
  for (const number of ["3/5", "12 days", taka(left), "6/10"]) await expect(main.getByText(number, { exact: true })).toBeVisible();

  await main.locator("label:visible", { has: page.getByRole("checkbox", { name: "Football with the team" }) }).click();
  await expect(main.getByText("4/5", { exact: true })).toBeVisible();
  await main.getByRole("link", { name: "Read 20 minutes" }).click();
  await page.getByRole("button", { name: "Mark done, Read 20 minutes" }).click();
  await expect(habit(page, "Read 20 minutes").getByText("13 days in a row")).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Add a habit" }).waitFor();
  await page.goto("/money/new");
  await page.getByLabel("Amount (৳)").fill(taka(left + 50_050).slice(1));
  await page.getByLabel(/^What for/).fill("New shoes");
  await page.getByLabel("Category").selectOption("Fun");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByText("৳500.50 over budget")).toBeVisible();
  await expect(page.getByRole("link", { name: /^New shoes/ })).toContainText(taka(left + 50_050));

  await page.goto("/home");
  for (const number of ["4/5", "13 days", "৳500.50 over budget"]) await expect(main.getByText(number, { exact: true })).toBeVisible();
});

test("five fast taps are five, and the taps of two devices are added together", async ({ page, browser }) => {
  const email = await makeAccount(page.request);
  await page.goto("/habits");
  const other = await secondDevice(browser, email);
  await other.goto("/habits");
  await expect(habit(other, "Drink 8 glasses").getByText("6 of 8 glasses today")).toBeVisible();

  let saved = 0;
  for (const device of [page, other]) {
    device.on("requestfinished", (request) => {
      if (request.url().endsWith("/taps")) saved += 1;
    });
  }
  // The first answer takes the longest.
  let wait = 640;
  await page.route("**/taps", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, (wait = wait / 2)));
    await route.continue();
  });
  const add = page.getByRole("button", { name: "Add one, Drink 8 glasses" });
  for (let taps = 0; taps < 5; taps += 1) await add.click({ delay: 0 });
  await expect(habit(page, "Drink 8 glasses").getByText(/^11 of 8 glasses today/)).toBeVisible();
  await other.getByRole("button", { name: "Add one, Drink 8 glasses" }).click();
  await other.getByRole("button", { name: "Add one, Drink 8 glasses" }).click();
  await expect.poll(() => saved).toBe(7);
  for (const device of [page, other]) {
    await device.reload();
    await expect(habit(device, "Drink 8 glasses").getByText(/^13 of 8 glasses today, 4 days in a row/)).toBeVisible();
  }
  await other.context().close();
});

test("a habit from its first day to its end", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/add");
  await page.getByRole("link", { name: "Habit", exact: true }).click();
  await page.getByLabel("What do you want to do every day?").fill("Stretch");
  await page.getByLabel(/^Reminder/).fill("07:30");
  await page.getByRole("button", { name: "Add the habit" }).click();
  await expect(habit(page, "Stretch").getByText("No streak yet")).toBeVisible();
  await page.getByRole("button", { name: "Mark done, Stretch" }).click();

  await habit(page, "Stretch").getByRole("link").click();
  await page.getByText("Yesterday", { exact: true }).click();
  await expect(page.getByText("2 days in a row", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^Reminder/)).toHaveValue("07:30");
  await page.getByRole("button", { name: "Stop the habit" }).click();
  await expect(page.getByText(/^This habit is stopped/)).toBeVisible();
  await page.getByRole("button", { name: "Start the habit again" }).click();
  // The streak begins again, and the longest one stays.
  await expect(page.getByText("No streak yet", { exact: true })).toBeVisible();
  await expect(page.getByText("Longest streak: 2 days in a row")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Yesterday" })).toBeChecked();

  await page.getByRole("button", { name: "Delete the habit" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/habits");
  await expect(habit(page, "Drink 8 glasses")).toBeVisible();
  await expect(habit(page, "Stretch")).toHaveCount(0);
});

test("another currency starts at nothing, and the first one comes back with all its entries", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/settings");
  await expect(page.getByText(/^Nothing is converted\./)).toBeVisible();
  await page.getByLabel("Currency").selectOption("US dollar ($)");
  await expect(page.getByText("Saved.")).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Main" });
  await menu.getByRole("link", { name: "Money" }).click();
  await expect(page.getByText("Nothing in this month")).toBeVisible();
  await expect(page.getByText(/entries in another currency: Bangladeshi taka/)).toBeVisible();
  await page.getByRole("link", { name: "Add spending or income" }).click();
  await page.getByLabel("Amount ($)").fill("12.5");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByRole("main").getByText("$12.50").first()).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Currency").selectOption("Bangladeshi taka (৳)");
  await expect(page.getByText("Saved.")).toBeVisible();
  await menu.getByRole("link", { name: "Money" }).click();
  await expect(page.getByText(taka(await leftToSpend(page)), { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/entries in another currency: US dollar/)).toBeVisible();
});

test("a budget counts from its month on, and the month before stays", async ({ page }) => {
  await tryDemo(page);
  const left = await leftToSpend(page);
  await page.goto("/money");
  await page.getByRole("button", { name: "Change the budget" }).click();
  await page.getByLabel(/^Budget for/).fill("15000");
  await page.getByRole("button", { name: "Save the budget" }).click();
  await expect(page.getByText("৳15,000 budget")).toBeVisible();
  await page.getByRole("button", { name: "Month before" }).click();
  await expect(page.getByText("৳20,000 budget")).toBeVisible();
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByText(taka(left - 500_000), { exact: true }).first()).toBeVisible();
});

test("spending is saved once when the answer got lost and somebody tries again", async ({ page }) => {
  await tryDemo(page);
  const left = await leftToSpend(page);
  // The API gets it and saves it, but its answer never reaches the page.
  await page.route("**/api/money/entries", async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.goto("/money/new");
  await page.getByLabel("Amount (৳)").fill("650");
  await page.getByLabel(/^What for/).fill("New shoes");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByText(/^The server cannot be reached/)).toBeVisible();

  await page.getByLabel("Amount (৳)").fill("750");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByRole("link", { name: /^New shoes/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^New shoes/ })).toContainText("৳750");
  await expect(page.getByText(taka(left - 75_000), { exact: true }).first()).toBeVisible();
});

test("the amount on Home stays in one line at every width", async ({ page }) => {
  await tryDemo(page);
  const amount = page.locator("section").filter({ has: page.getByRole("link", { name: "Left to spend" }) }).getByText(/^৳[0-9,]+$/).first();
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const lines = await amount.evaluate((text) => {
      const range = document.createRange();
      range.selectNodeContents(text);
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
    });
    expect(lines, `at ${width} pixels`).toBe(1);
  }
});
