import { expect, test, type Browser, type Page, type WebSocketRoute } from "@playwright/test";
import { ask, makeAccount, makeGroup } from "../people.ts";

/** Without the test servers of Supabase, messages come by asking now and then. */
const isLive = !!process.env.TEST_REALTIME_URL;
const inTime = { timeout: isLive ? 4_000 : 20_000 };

async function openPerson(browser: Browser, name: string) {
  const page = await (await browser.newContext()).newPage();
  await makeAccount(page.request, name);
  return page;
}
const field = (page: Page) => page.getByLabel("Message", { exact: true });
const write = async (page: Page, text: string) => {
  await field(page).fill(text);
  await field(page).press("Enter");
};
const more = (page: Page, text: string) => page.getByRole("button", { name: new RegExp(`^More for the message.*${text}`) }).click();
const lineOf = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });

/** Two people who have the same chat on their screens. */
async function openChats(browser: Browser) {
  const [tisha, rafi] = [await openPerson(browser, "Tisha"), await openPerson(browser, "Rafi")];
  const { id, code } = await makeGroup(tisha.request, "Trip");
  await ask(rafi.request, "POST", "/invites/join", { code });
  for (const page of [tisha, rafi]) {
    await page.goto(`/groups/${id}/chat`);
    await expect(page.getByText("Rafi has joined").or(page.getByText("You have joined"))).toBeVisible();
  }
  if (isLive) await expect(tisha.getByText("2 members, 2 online")).toBeVisible({ timeout: 65_000 });
  return { tisha, rafi, id, close: () => Promise.all([tisha.context().close(), rafi.context().close()]) };
}

test("two people chat live: messages, typing, seen, answers, reactions, changes and the end", async ({ browser }) => {
  test.setTimeout(150_000);
  const { tisha, rafi, id, close } = await openChats(browser);

  await write(tisha, "Who comes along?");
  await expect(rafi.getByText("Who comes along?")).toBeVisible(inTime);
  await expect(tisha.getByText("Seen by Rafi")).toBeVisible(isLive ? inTime : { timeout: 70_000 });

  if (isLive) {
    await field(rafi).pressSequentially("I do");
    await expect(tisha.getByText("Rafi is typing")).toBeVisible(inTime);
    await field(rafi).fill("");
  }
  await more(rafi, "Who comes along");
  await rafi.getByRole("button", { name: "Answer", exact: true }).click();
  await write(rafi, "I do");
  await expect(lineOf(tisha, "I do").getByText("Who comes along?")).toBeVisible(inTime);

  await more(tisha, "I do");
  await tisha.getByRole("button", { name: "React with 🎉" }).click();
  await expect(rafi.getByRole("button", { name: "🎉 1, Tisha" })).toBeVisible(inTime);

  await more(rafi, "I do");
  await rafi.getByRole("button", { name: "Change", exact: true }).click();
  await field(rafi).fill("I do, with my brother");
  await rafi.getByRole("button", { name: "Save" }).click();
  await expect(tisha.getByText("I do, with my brother")).toBeVisible(inTime);

  // The photo arrives small, and as a picture that the browser can show.
  await rafi.getByLabel("Photo", { exact: true }).setInputFiles("tests/tea.jpg");
  await rafi.getByRole("button", { name: "Send", exact: true }).click();
  const photo = tisha.getByAltText("Photo of Rafi");
  await expect(photo).toBeVisible(inTime);
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(100);

  await more(tisha, "I do, with");
  await tisha.getByRole("button", { name: "Delete", exact: true }).click();
  await tisha.getByRole("button", { name: "Delete the message" }).click();
  await expect(rafi.getByText("Deleted message").first()).toBeVisible(inTime);
  await expect(rafi.getByText("I do, with my brother")).toBeHidden();

  // Rafi is removed while the chat is open, and hears nothing after that.
  const { members } = await (await tisha.request.get(`/api/groups/${id}`)).json().then(({ group }: { group: { members: { id: string; name: string }[] } }) => group);
  await ask(tisha.request, "DELETE", `/groups/${id}/members/${members.find(({ name }) => name === "Rafi")!.id}`);
  await expect(rafi.getByText("This chat is over for you")).toBeVisible(inTime);
  await write(tisha, "Without Rafi");
  await expect(tisha.getByText("Without Rafi")).toBeVisible();
  await expect(rafi.getByText("Without Rafi")).toBeHidden();
  await close();
});

test("a lost connection: what somebody writes waits, and nothing of the others is missing after it", async ({ browser }) => {
  test.setTimeout(120_000);
  const { tisha, rafi, id, close } = await openChats(browser);
  // "Offline" in a test browser can leave a live connection open that is already there, so this page gets one that the test can close.
  const live: WebSocketRoute[] = [];
  await rafi.routeWebSocket(/\/realtime\//, (connection) => {
    connection.connectToServer();
    live.push(connection);
  });
  await rafi.goto(`/groups/${id}/chat`);
  if (isLive) await expect(rafi.getByText("2 members, 2 online")).toBeVisible({ timeout: 65_000 });
  await rafi.context().setOffline(true);
  await Promise.all(live.splice(0).map((connection) => connection.close()));
  await write(rafi, "From the train");
  await expect(rafi.getByText("Waits for the internet")).toBeVisible();
  await write(tisha, "One");
  await write(tisha, "Two");
  await expect(tisha.getByText("Two", { exact: true })).toBeVisible();
  await expect(rafi.getByText("Two", { exact: true })).toBeHidden();
  await rafi.context().setOffline(false);
  await expect(rafi.getByText("Two", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(rafi.getByText("Waits for the internet")).toBeHidden({ timeout: 65_000 });
  await expect(tisha.getByText("From the train")).toBeVisible(inTime);
  await expect(rafi.getByText("From the train")).toHaveCount(1);
  await close();
});

test("a long chat stays where somebody reads, and shows that something new has come", async ({ browser }) => {
  test.setTimeout(120_000);
  const { tisha, rafi, id, close } = await openChats(browser);
  for (let number = 1; number <= 60; number++) await ask(tisha.request, "POST", `/groups/${id}/messages`, { id: crypto.randomUUID(), text: `Number ${number}` });
  await rafi.reload();
  await expect(rafi.getByText("Number 60")).toBeInViewport();
  const list = rafi.getByRole("region", { name: "Messages and what has happened" });
  await list.hover();
  await rafi.mouse.wheel(0, -900);
  const old = rafi.getByText("Number 45", { exact: true });
  await old.scrollIntoViewIfNeeded();
  await rafi.waitForTimeout(300);
  const before = (await old.boundingBox())!.y;
  await write(tisha, "Something new");
  await expect(rafi.getByText("Something new")).toBeAttached(inTime);
  await expect(rafi.getByRole("button", { name: "New messages" })).toBeVisible();
  expect(Math.abs((await old.boundingBox())!.y - before)).toBeLessThan(3);
  await rafi.getByRole("button", { name: "New messages" }).click();
  await expect(rafi.getByText("Something new")).toBeInViewport();
  await list.evaluate((element) => element.scrollTo(0, -element.scrollHeight));
  await expect(rafi.getByText("Number 1", { exact: true })).toBeAttached();
  await close();
});

test("a blocked person is gone from the chat and the numbers, is not told, and comes back from the settings", async ({ browser }) => {
  test.setTimeout(120_000);
  const { tisha, rafi, id, close } = await openChats(browser);
  await write(rafi, "You are all stupid");
  await more(tisha, "You are all stupid");
  await tisha.getByRole("button", { name: "Report", exact: true }).click();
  await tisha.getByRole("button", { name: "Report the message" }).click();
  await expect(tisha.getByText("Thank you. The email was sent.")).toBeVisible();
  await tisha.getByRole("button", { name: "Block Rafi" }).click();
  await tisha.getByRole("button", { name: "Block Rafi" }).click();
  await expect(tisha.getByText(/^You have blocked Rafi\./)).toBeVisible();
  await expect(tisha.getByText("You are all stupid")).toBeHidden();

  await write(rafi, "And this?");
  await write(tisha, "Nice weather");
  await expect(rafi.getByText("Nice weather")).toBeVisible(inTime);
  await expect(rafi.getByText("And this?")).toBeVisible();
  await expect(tisha.getByText("And this?")).toBeHidden();
  await tisha.goto("/groups");
  await write(rafi, "Hello?");
  await tisha.reload();
  // The sample groups have new messages, but this one has none.
  await expect(tisha.getByRole("link", { name: /^Trip.*You: Nice weather$/ })).toBeVisible();

  await tisha.goto("/settings/blocked");
  await tisha.getByRole("button", { name: "Unblock Rafi" }).click();
  await expect(tisha.getByText(/^You have not blocked anybody/)).toBeVisible();
  await tisha.goto(`/groups/${id}/chat`);
  for (const text of ["You are all stupid", "And this?", "Hello?"]) await expect(tisha.getByText(text)).toBeVisible();
  await close();
});

test("a guest opens the link of a demo in the same browser, chats with the visitor, and leaves", async ({ context, page: nadia }) => {
  test.setTimeout(150_000);
  await nadia.goto("/");
  await nadia.getByRole("button", { name: "Try the demo" }).click();
  await expect(nadia.getByRole("heading", { level: 1, name: /, Nadia$/ })).toBeVisible();
  const { id, code } = await makeGroup(context.request, "Picnic");
  await nadia.goto(`/groups/${id}/chat`);

  const sam = await context.newPage();
  await sam.goto(`/join/${code}`);
  await expect(sam.getByText("Nadia stays logged in on the other pages.", { exact: false })).toBeVisible();
  await sam.getByLabel("Your name").fill("Sam");
  await sam.getByRole("button", { name: "Join as a guest" }).click();
  await expect(sam).toHaveURL(new RegExp(`/guest/groups/${id}/chat$`));
  await expect(sam.getByText(/^You are a guest in a demo, until/)).toBeVisible();
  await write(sam, "Hello Nadia");
  await expect(nadia.getByText("Hello Nadia")).toBeVisible({ timeout: 20_000 });
  await write(nadia, "Hello Sam");
  await expect(sam.getByText("Hello Sam")).toBeVisible({ timeout: 20_000 });

  // Each tab stays the same person, also when it is loaded again.
  for (const [page, name] of [[nadia, "Hello Nadia"], [sam, "Hello Sam"]] as const) {
    await page.reload();
    await expect(page.getByText(name)).toBeVisible();
  }
  await expect(nadia.getByText(/^Your private demo, until/)).toBeVisible();
  await expect(sam.getByText(/^You are a guest in a demo, until/)).toBeVisible();

  await sam.getByRole("button", { name: "Leave" }).click();
  await expect(sam.getByText(/^You have left the group/)).toBeVisible();
  await expect(nadia.getByText("Sam has left")).toBeVisible({ timeout: 20_000 });
  await nadia.getByRole("button", { name: "Leave the demo" }).click();
  await expect(nadia.getByText("You have left the demo. Its data is deleted.")).toBeVisible();
});
