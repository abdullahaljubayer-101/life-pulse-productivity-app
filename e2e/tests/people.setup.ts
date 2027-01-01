import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect, test as setup, type APIRequestContext } from "@playwright/test";
import { ask, makeAccount, makeGroup, savedAs, savedDemoGroup, savedGroup } from "../people.ts";

setup("a visitor of the demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Nadia$/ })).toBeVisible();
  await page.context().storageState({ path: savedAs.visitor });
});

setup("a guest of a demo", async ({ playwright, baseURL }) => {
  const nadia = await playwright.request.newContext({ baseURL });
  await ask(nadia, "POST", "/demo");
  const group = await makeGroup(nadia, "Picnic by the river");
  const project = await ask<{ id: string }>(nadia, "POST", "/projects", { name: "What we bring", groupId: group.id });
  await ask(nadia, "POST", "/todos", { title: "Tea and cups", projectId: project.id });
  await ask(nadia, "POST", `/groups/${group.id}/messages`, { id: randomUUID(), text: "Who can bring a blanket?" });

  const guest = await playwright.request.newContext({ baseURL });
  const joined = await guest.post("/api/demo/join", { headers: { "X-Life-Pulse": "1", "X-Session": "guest" }, data: { code: group.code, name: "Sam" } });
  expect(joined.ok(), await joined.text()).toBe(true);
  await guest.storageState({ path: savedAs.guest });
  for (const one of [nadia, guest]) await one.dispose();
  writeFileSync(savedDemoGroup, JSON.stringify(group));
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
  const todo = await ask<{ id: string }>(context.request, "POST", "/todos", { title: "Buy the train tickets", projectId: project.id, assigneeId: rafi.id, dueTime: null });

  // A chat with everything that can stand in one.
  const say = (from: APIRequestContext, message: object) => ask<{ id: string }>(from, "POST", `/groups/${group.id}/messages`, { id: randomUUID(), ...message });
  const bus = await say(friend, { text: "I found a bus for Friday, 10 pm from Dhaka. See https://example.com/buses/sylhet" });
  await say(context.request, { text: "Nice!\nHow much is a seat?", replyToId: bus.id });
  const wrong = await say(friend, { text: "৳1,100" });
  await ask(friend, "DELETE", `/groups/${group.id}/messages/${wrong.id}`);
  const price = await say(friend, { text: "৳1,200 each. I can book five." });
  await ask(context.request, "PUT", `/groups/${group.id}/messages/${price.id}/reactions/${encodeURIComponent("👍")}`);
  await ask(friend, "PUT", `/groups/${group.id}/messages/${price.id}/reactions/${encodeURIComponent("🎉")}`);
  const photo = { name: "tea.jpg", mimeType: "image/jpeg", buffer: readFileSync("tests/tea.jpg") };
  const sent = await friend.post(`/api/groups/${group.id}/photos`, { headers: { "X-Life-Pulse": "1" }, multipart: { id: randomUUID(), text: "The tea gardens", photo } });
  expect(sent.ok(), await sent.text()).toBe(true);
  const last = await ask<{ number: number }>(context.request, "POST", `/groups/${group.id}/messages`, { id: randomUUID(), todoId: todo.id });
  await friend.put(`/api/groups/${group.id}/read`, { headers: { "X-Life-Pulse": "1" }, data: { number: last.number } });
  await friend.dispose();
  writeFileSync(savedGroup, JSON.stringify(group));
});
