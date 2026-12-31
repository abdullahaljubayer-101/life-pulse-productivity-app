import { expect, test, type Page } from "@playwright/test";
import { codeFor, makeAccount, newEmail, password } from "../people.ts";

const homeOf = (page: Page, name: string) => page.getByRole("heading", { level: 1, name: new RegExp(`, ${name}$`) });

async function logIn(page: Page, email: string, withPassword = password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("somebody makes an account with the code from the email, logs out and in again", async ({ page, context }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Name").fill("Tisha");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the code" }).click();

  await page.getByLabel("Code from the email").fill("000 00");
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(page.getByText("The code has 6 numbers.")).toBeVisible();
  await page.getByLabel("Code from the email").fill(await codeFor(email));
  await page.getByRole("button", { name: "Go on" }).click();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Make my account" }).click();
  await expect(homeOf(page, "Tisha")).toBeVisible();

  // No script on the page can read the token.
  const session = (await context.cookies()).find(({ name }) => name === "session");
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const readable = await page.evaluate(() => JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }]));
  expect(readable).not.toContain(session!.value);

  await page.reload();
  await expect(homeOf(page, "Tisha")).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.getByText("You are logged out.")).toBeVisible();
  await page.goBack();
  await expect(page.getByText(email)).toBeHidden();

  await logIn(page, email, "wrong password 1");
  await expect(page.getByRole("alert")).toHaveText("The email or the password is wrong.");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(homeOf(page, "Tisha")).toBeVisible();
});

test("a forgotten password gets a new one, and other devices are logged out", async ({ page, browser }) => {
  const other = await browser.newContext();
  const email = await makeAccount(other.request);
  const otherPage = await other.newPage();
  await otherPage.goto("/home");
  await expect(homeOf(otherPage, "Tisha")).toBeVisible();

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // The page before has an input with the same name.
  await expect(page.getByRole("heading", { level: 1, name: "New password" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the code" }).click();
  await page.getByLabel("Code from the email").fill(await codeFor(email, 2));
  await page.getByLabel("New password").fill("another password 2");
  await page.getByRole("button", { name: "Save and log in" }).click();
  await expect(homeOf(page, "Tisha")).toBeVisible();

  await otherPage.reload();
  await expect(otherPage.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
  await logIn(otherPage, email);
  await expect(otherPage.getByRole("alert")).toHaveText("The email or the password is wrong.");
  await other.close();
});

test("signing up with the email of somebody else looks the same and changes nothing", async ({ page, browser }) => {
  const other = await browser.newContext();
  const email = await makeAccount(other.request);
  const texts: string[] = [];
  for (const address of [email, newEmail()]) {
    await page.goto("/signup");
    await page.getByLabel("Name").fill("Somebody");
    await page.getByLabel("Email").fill(address);
    await page.getByRole("button", { name: "Send the code" }).click();
    await expect(page.getByLabel("Code from the email")).toBeVisible();
    texts.push((await page.getByRole("main").innerText()).replace(address, "..."));
    await page.getByRole("button", { name: "Use another email" }).click();
  }
  expect(texts[0]).toBe(texts[1]);
  await logIn(page, email);
  await expect(homeOf(page, "Tisha")).toBeVisible();
  await other.close();
});

test("the password can be changed, and the account deleted", async ({ page, context }) => {
  const email = await makeAccount(context.request);
  await page.goto("/settings");
  await page.getByRole("link", { name: "Change password" }).click();
  await page.getByLabel("Password now").fill(password);
  await page.getByLabel("New password").fill("another password 2");
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page.getByText("Your password is changed.")).toBeVisible();

  await page.getByRole("link", { name: "Delete account" }).click();
  await expect(page.getByText(/Your login stays, because it also opens the other apps/)).toBeVisible();
  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("This is not your password.")).toBeVisible();
  await page.getByLabel("Your password").fill("another password 2");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("Everything that you had in Life Pulse is deleted.")).toBeVisible();
  expect((await context.request.get("/api/me")).status()).toBe(401);

  await logIn(page, email, "another password 2");
  await expect(page.getByText(/Please check your name/)).toBeVisible();
});

test("nobody gets in without a log-in, and no other site can act for somebody", async ({ page, context }) => {
  for (const path of ["/home", "/todos", "/money", "/settings", "/settings/delete"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Log in");
  }
  for (const path of ["me", "me/export"]) expect((await context.request.get(`/api/${path}`)).status()).toBe(401);

  await makeAccount(context.request);
  const withoutHeader = await context.request.patch("/api/me", { data: { name: "Changed" } });
  expect(withoutHeader.status()).toBe(403);
  await page.goto("/home");
  await expect(homeOf(page, "Tisha")).toBeVisible();
});
