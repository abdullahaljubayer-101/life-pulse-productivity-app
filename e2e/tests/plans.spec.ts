import { expect, test, type Page } from "@playwright/test";
import { makeAccount } from "../people.ts";

async function tryDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /, Nadia$/ })).toBeVisible();
}
const list = (page: Page, name: string) => page.locator("section", { has: page.getByRole("heading", { name, exact: true }) });
/** A screen reader and a keyboard use the checkbox itself. A finger taps the circle around it. */
const tick = (page: Page, name: string) => page.locator("label", { has: page.getByRole("checkbox", { name, exact: true }) }).click();

test("a to-do from the first word to the last tick, with its next day", async ({ page }) => {
  await tryDemo(page);
  await page.getByRole("link", { name: "Add new" }).click();
  await page.getByRole("link", { name: "To-do", exact: true }).click();
  await page.getByLabel("What do you want to do?").fill("Water the plants");
  await page.getByLabel("Time").fill("23:59");
  await page.getByLabel("Priority").selectOption("High");
  await page.getByLabel("Category").selectOption("Home");
  await page.getByLabel("Repeat").selectOption("Every day");
  await page.getByLabel("Reminder").selectOption("10 minutes before");
  await page.getByRole("button", { name: "Add a step" }).click();
  await page.getByLabel("Step 1", { exact: true }).fill("Kitchen");
  await page.getByLabel("Step 1", { exact: true }).press("Enter");
  await expect(page.getByLabel("Step 2", { exact: true })).toBeFocused();
  await page.keyboard.type("Balcony");
  await page.getByRole("button", { name: "Add the to-do" }).click();

  const open = list(page, "Still to do");
  await expect(open.getByRole("link", { name: /^Water the plants/ })).toContainText("11:59 pm, every day, Home");
  await tick(page, "Kitchen");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Kitchen", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Balcony", exact: true })).not.toBeChecked();

  // It moves to "Done today", and tomorrow's one starts with open steps.
  await tick(page, "Water the plants");
  await expect(list(page, "Done today").getByRole("link", { name: /^Water the plants/ })).toBeVisible();
  const tomorrow = list(page, "Tomorrow");
  await expect(tomorrow.getByRole("link", { name: /^Water the plants/ })).toBeVisible();
  await expect(tomorrow.getByRole("checkbox", { name: "Kitchen", exact: true })).not.toBeChecked();

  // The search finds it by a step, and deleting ends the row.
  await page.getByRole("link", { name: "Search" }).click();
  await page.getByLabel("What are you looking for?").fill("balcony");
  await expect(page.getByRole("link", { name: /^Water the plants/ })).toHaveCount(2);
  await page.getByRole("link", { name: /^Water the plants.*Tomorrow/ }).click();
  await page.getByRole("button", { name: "Delete the to-do" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?text=balcony$/);
  await expect(page.getByRole("link", { name: /^Water the plants/ })).toHaveCount(1);
});

test("many ticks at once all stay, also when the first one takes the longest", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/todos");
  let wait = 800;
  await page.route("**/done", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, (wait = wait / 2)));
    await route.continue();
  });
  const names = ["Football with the team", "Prepare the team meeting", "Finish chapter 4", "Dentist"];
  for (const name of names) await tick(page, name);
  // Twice more on the same one: the last tap counts.
  await tick(page, "Dentist");
  await tick(page, "Dentist");
  for (const isNewVisit of [false, true]) {
    if (isNewVisit) await page.reload();
    for (const name of names) {
      await expect(list(page, "Done today").getByRole("checkbox", { name, exact: true })).toBeChecked();
    }
  }
  await expect(list(page, "Still to do").getByRole("checkbox", { name: "Call the landlord" })).not.toBeChecked();
});

test("a project gets a to-do, and leaves it behind when it is deleted", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/projects");
  await page.getByRole("link", { name: "Add a project" }).click();
  await page.getByLabel("Name").fill("Move to the new flat");
  await page.getByRole("button", { name: "Add the project" }).click();
  await page.getByRole("link", { name: "Add a to-do" }).click();
  await expect(page.getByLabel("Project")).toHaveValue(/.+/);
  await page.getByLabel("What do you want to do?").fill("Pack the books");
  await page.getByRole("button", { name: "Add the to-do" }).click();
  await expect(page.getByText("0/1")).toBeVisible();
  await tick(page, "Pack the books");
  await expect(page.getByText("1/1")).toBeVisible();
  await tick(page, "Pack the books");

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Delete the project" }).click();
  await expect(page.getByLabel("Keep 1 to-do")).toBeChecked();
  await page.getByRole("button", { name: "Delete the project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(page.getByText("Move to the new flat")).toHaveCount(0);
  await page.goto("/todos");
  await expect(page.getByRole("link", { name: "Pack the books" })).toBeVisible();
});

test("the calendar shows a monthly to-do on the last day of a short month, and goes back to the 31st", async ({ page }) => {
  await tryDemo(page);
  await page.goto("/calendar?day=2030-01-31");
  await page.getByRole("link", { name: "Add a to-do on this day" }).click();
  await page.getByLabel("What do you want to do?").fill("Pay the rent");
  await page.getByLabel("Repeat").selectOption("Every month");
  await expect(page.getByText("On the 31st. A shorter month uses its last day.")).toBeVisible();
  await page.getByRole("button", { name: "Add the to-do" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "January 2030" })).toBeVisible();
  for (const [month, day] of [["February", 28], ["March", 31], ["April", 30]] as const) {
    await page.getByRole("button", { name: "Next month" }).click();
    await page.getByRole("button", { name: new RegExp(`, ${day} ${month} 2030, \\d+ things?$`) }).click();
    await expect(page.getByRole("link", { name: /Pay the rent/ })).toBeVisible();
  }
});

test("a new account is filled with samples, and gets rid of them with everything else left", async ({ page }) => {
  await makeAccount(page.request);
  await page.goto("/todos");
  await expect(list(page, "Still to do").getByText("Sample")).toHaveCount(2);
  await tick(page, "Football with the team");
  await expect(list(page, "Done today").getByRole("checkbox", { name: "Football with the team" })).toBeChecked();
  await page.getByRole("link", { name: "Add a to-do" }).click();
  await page.getByLabel("What do you want to do?").fill("My own to-do");
  await page.getByRole("button", { name: "Add the to-do" }).click();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Remove the sample data" }).click();
  await expect(page.getByText("You have changed or ticked off 1 of them. It is deleted too.")).toBeVisible();
  await page.getByRole("button", { name: /^Remove \d+ samples$/ }).click();
  await expect(page.getByText("All samples are removed.")).toBeVisible();
  await page.goto("/todos");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: "My own to-do" })).toBeVisible();
});
