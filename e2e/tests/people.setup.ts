import { expect, test as setup } from "@playwright/test";
import { makeAccount, savedAs } from "../people.ts";

setup("a visitor of the demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
  await page.context().storageState({ path: savedAs.visitor });
});

setup("a person with an account", async ({ context }) => {
  await makeAccount(context.request);
  await context.storageState({ path: savedAs.person });
});
