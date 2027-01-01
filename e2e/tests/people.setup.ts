import { writeFileSync } from "node:fs";
import { expect, test as setup } from "@playwright/test";
import { ask, makeAccount, makeGroup, savedAs, savedGroup } from "../people.ts";

setup("a visitor of the demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
  await page.context().storageState({ path: savedAs.visitor });
});

setup("a person with an account and a group", async ({ context, playwright, baseURL }) => {
  await makeAccount(context.request);
  await context.storageState({ path: savedAs.person });
  const group = await makeGroup(context.request, "Family trip with a very long name");
  const project = await ask<{ id: string }>(context.request, "POST", "/projects", { name: "Sylhet in spring", groupId: group.id, deadline: "2027-12-31" });

  const friend = await playwright.request.newContext({ baseURL });
  await makeAccount(friend, "Rafi");
  const { group: joined } = await ask<{ group: { members: { id: string; name: string }[] } }>(friend, "POST", "/invites/join", { code: group.code });
  const rafi = joined.members.find(({ name }) => name === "Rafi")!;
  await ask(friend, "POST", "/todos", { title: "Look for a hotel", projectId: project.id });
  await ask(context.request, "POST", "/todos", { title: "Buy the train tickets", projectId: project.id, assigneeId: rafi.id, dueTime: null });
  await friend.dispose();
  writeFileSync(savedGroup, JSON.stringify(group));
});
