import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, type APIRequestContext } from "@playwright/test";

/** Who uses the browser. Made once for each run by people.setup.ts, for tests that change nothing about them. */
export const savedAs = { visitor: "results/visitor.json", person: "results/person.json", guest: "results/guest.json" };
/** A group of the person, with a link, one more member and one shared project. */
export const savedGroup = "results/group.json";
/** The group of a demo where the guest is. */
export const savedDemoGroup = "results/demo-group.json";

export const password = "right password 1";
export const newEmail = () => `e2e-${randomUUID().slice(0, 8)}@example.com`;

const mailbox = "../backend/.emails";

/** The newest code for this address. Without a mail account, the API writes its emails into a folder. */
export async function codeFor(email: string, sent = 1): Promise<string> {
  const find = () => {
    // The folder comes with the first email.
    const files = (existsSync(mailbox) ? readdirSync(mailbox) : []).filter((name) => name.endsWith(".json")).sort();
    const emails = files.map((name) => JSON.parse(readFileSync(`${mailbox}/${name}`, "utf8")) as { to: string; subject: string });
    return emails.filter(({ to, subject }) => to === email && /^\d{6} /.test(subject));
  };
  await expect.poll(() => find().length, { message: `email ${sent} for ${email}` }).toBe(sent);
  return find().at(-1)!.subject.slice(0, 6);
}

/** The same steps as on the page, but faster. The browser of this request is logged in afterwards. */
export async function makeAccount(request: APIRequestContext, name = "Tisha"): Promise<string> {
  const email = newEmail();
  const send = async (path: string, data: object) => {
    const answer = await request.post(`/api/auth/${path}`, { data, headers: { "X-Life-Pulse": "1" } });
    expect(answer.status(), await answer.text()).toBe(200);
    return (await answer.json()) as { codeId: string };
  };
  const { codeId } = await send("sign-up", { email, name });
  await send("sign-up/confirm", { codeId, code: await codeFor(email), password });
  return email;
}

/** Asks the API as the person who is logged in there. */
export async function ask<Answer>(request: APIRequestContext, method: "POST" | "PUT" | "DELETE", path: string, data: object = {}): Promise<Answer> {
  const answer = await request.fetch(`/api${path}`, { method, data, headers: { "X-Life-Pulse": "1" } });
  expect(answer.ok(), await answer.text()).toBe(true);
  return (await answer.json()) as Answer;
}

/** Makes a group, and gives its id and its invite code. */
export async function makeGroup(request: APIRequestContext, name: string): Promise<{ id: string; code: string }> {
  const { group } = await ask<{ group: { id: string } }>(request, "POST", "/groups", { name });
  const { code } = await ask<{ code: string }>(request, "PUT", `/groups/${group.id}/invite`);
  return { id: group.id, code };
}
