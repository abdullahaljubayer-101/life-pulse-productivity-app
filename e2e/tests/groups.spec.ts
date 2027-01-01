import { expect, test, type Page } from "@playwright/test";
import { makeAccount, password } from "../people.ts";

const tick = (page: Page, name: string) => page.locator("label", { has: page.getByRole("checkbox", { name, exact: true }) }).click();

/** The list leads to the chat, and the top of the chat to the group. */
const openGroup = async (page: Page) => {
  await page.getByRole("link", { name: /^Trip to Sylhet/ }).click();
  await page.getByRole("link", { name: "People and projects" }).click();
};

test("two people plan a trip: a link, a shared project, a given to-do, and what stays at the end", async ({ page, browser }) => {
  await makeAccount(page.request, "Tisha");
  await page.goto("/groups");
  await page.getByRole("link", { name: "Make a group" }).click();
  await page.getByLabel("Name").fill("Trip to Sylhet");
  await page.getByRole("button", { name: "Make the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trip to Sylhet" })).toBeVisible();
  await page.getByRole("button", { name: "Make a link" }).click();
  const address = await page.getByText(/\/join\/[A-Z2-9]{5}-[A-Z2-9]{5}$/).innerText();

  // The other one has no account in this browser yet, sees only the name of the group, and comes back to it after the login.
  const other = await (await browser.newContext()).newPage();
  const email = await makeAccount(other.request, "Rafi");
  await other.context().clearCookies();
  await other.goto(new URL(address).pathname);
  await expect(other.getByText("1 person is in it.", { exact: false })).toBeVisible();
  await other.getByRole("link", { name: "Log in" }).click();
  await other.getByLabel("Email").fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Log in" }).click();
  await other.getByRole("button", { name: "Join as Rafi" }).click();
  await expect(other.getByRole("heading", { level: 1, name: "Trip to Sylhet" })).toBeVisible();
  await expect(other.getByText("Tisha has made the group")).toBeVisible();

  // Tisha brings a project of her own, and gives a to-do to Rafi.
  await page.goto("/projects");
  await page.getByRole("link", { name: /^Cox's Bazar trip/ }).click();
  await page.getByRole("button", { name: "Share with a group" }).click();
  await page.getByLabel("Group", { exact: true }).selectOption("Trip to Sylhet");
  await page.getByRole("button", { name: "Share the project" }).click();
  await expect(page.getByText("Everybody in Trip to Sylhet can see this project. You have shared it.")).toBeVisible();
  await page.getByRole("link", { name: "Add a to-do" }).click();
  await page.getByLabel("What do you want to do?").fill("Ask about the boat");
  await page.getByLabel("Who does it?").selectOption("Rafi");
  await page.getByRole("button", { name: "Add the to-do" }).click();
  await expect(page.getByText("For Rafi")).toBeVisible();

  // It stands in Rafi's own list, and Tisha sees who has done it.
  await other.goto("/todos");
  await tick(other, "Ask about the boat");
  await page.reload();
  await expect(page.getByText("Done by Rafi")).toBeVisible();

  // Rafi cannot delete the project, and after leaving sees nothing of it. Tisha still has all of it, also after the group.
  await other.goto("/projects");
  await other.getByRole("link", { name: /^Cox's Bazar trip.*Trip to Sylhet/ }).click();
  await other.getByRole("link", { name: "Edit" }).click();
  await expect(other.getByText("Only Tisha can delete this project, because Tisha has shared it.")).toBeVisible();
  const project = other.url();
  await other.goto("/groups");
  await openGroup(other);
  await other.getByRole("button", { name: "Leave the group" }).click();
  await other.getByRole("group", { name: "Leave the group" }).getByRole("button", { name: "Leave the group" }).click();
  await expect(other.getByRole("link", { name: "Make a group" })).toBeVisible();
  await expect(other.getByRole("link", { name: /^Trip to Sylhet/ })).toBeHidden();
  await other.goto(project);
  await expect(other.getByText("Only Tisha can delete this project", { exact: false })).toBeHidden();
  await other.context().close();

  await page.goto("/groups");
  await openGroup(page);
  await page.getByRole("button", { name: "Leave and delete the group" }).click();
  await page.getByRole("group", { name: "Leave and delete the group" }).getByRole("button", { name: "Delete the group" }).click();
  await expect(page.getByRole("link", { name: "Make a group" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Trip to Sylhet/ })).toBeHidden();
  await page.goto("/projects");
  await page.getByRole("link", { name: /^Cox's Bazar trip/ }).click();
  await expect(page.getByText("Only you can see this project.")).toBeVisible();
  await expect(page.getByText("Ask about the boat")).toBeVisible();
});
