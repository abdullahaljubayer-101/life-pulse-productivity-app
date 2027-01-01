import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { chatsSchema, reportedSchema } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import { limits } from "../../src/limits/limits.ts";
import { byHand } from "../../src/moderation/by-hand.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let emails: MemoryEmailSender;
let [tisha, rafi, stranger]: Device[] = [];
let group: string;
beforeEach(async () => {
  [database, auth, emails] = [createMemoryDatabase(), new MemoryAuthProvider(), new MemoryEmailSender()];
  app = await startApp({ database, auth, emails, settings: { gmail: { user: "owner@example.com", appPassword: "secret" } } });
  tisha = await signedIn(app, auth, "tisha");
  rafi = await signedIn(app, auth, "rafi", openPhone(app));
  stranger = await signedIn(app, auth, "stranger");
  for (const [device, name] of [[tisha, "Tisha"], [rafi, "Rafi <b>"]] as const) await device.send("patch", "/me", { name });
  group = await makeGroup(tisha, rafi);
});
afterEach(() => app.close());

const blocked = async (device: Device) => chatsSchema.parse((await device.send("get", "/chats")).body).blocked.map(({ name }) => name);
const chatOf = async (device: Device) => chatsSchema.parse((await device.send("get", "/chats")).body).chats.find(({ groupId }) => groupId === group)!;
const report = (device: Device, id: string) => device.send("post", `/groups/${group}/messages/${id}/report`);

describe("blocking", () => {
  it("takes the messages of a person out of the number of new ones, and can be taken back", async () => {
    await say(rafi!, group, "Hello");
    const id = await idOf(rafi!);
    expect((await chatOf(tisha!)).unread).toBe(1);
    expect((await tisha!.send("put", `/blocks/${id}`)).body).toEqual({ blocked: [{ id, name: "Rafi <b>" }] });
    await tisha!.send("put", `/blocks/${id}`);
    expect(await blocked(tisha!)).toEqual(["Rafi <b>"]);
    expect(await chatOf(tisha!)).toMatchObject({ unread: 0 });
    expect((await chatOf(tisha!)).last?.text).not.toBe("Hello");

    await tisha!.send("delete", `/blocks/${id}`);
    expect(await blocked(tisha!)).toEqual([]);
    expect((await chatOf(tisha!)).unread).toBe(1);
  });

  it("is not told to the other person, who sees everything as before", async () => {
    const before = await read(rafi!, group);
    await tisha!.send("put", `/blocks/${await idOf(rafi!)}`);
    expect(await blocked(rafi!)).toEqual([]);
    expect(await read(rafi!, group)).toEqual(before);
  });

  it("gives the same answer for people from other groups, invented ones and oneself", async () => {
    const answers = [await idOf(stranger!), randomUUID(), await idOf(tisha!)].map((id) => tisha!.send("put", `/blocks/${id}`));
    for (const answer of await Promise.all(answers)) expect([answer.status, refusalOf(answer).message]).toEqual([404, "This person is not here any more."]);
    expect(await blocked(tisha!)).toEqual([]);
  });
});

describe("reporting", () => {
  it("sends one email with a copy, also when it is asked for again", async () => {
    const message = await say(rafi!, group, "Something bad <script>");
    expect(reportedSchema.parse((await report(tisha!, message.id)).body)).toEqual({ isSent: true, email: null });
    expect((await report(tisha!, message.id)).body).toEqual({ isSent: true, email: null });
    expect(emails.sent).toHaveLength(1);
    const [email] = emails.sent;
    expect(email).toMatchObject({ to: "owner@example.com", subject: "A message in Life Pulse was reported" });
    for (const part of ["Something bad <script>", message.id, group, await idOf(rafi!), await idOf(tisha!), "Rafi <b>"]) expect(email!.text).toContain(part);
    expect(email!.html).not.toMatch(/<script>|Rafi <b>/);
    // The other person sees nothing of it.
    expect((await read(rafi!, group)).messages.at(-1)).toEqual(message);
  });

  it("is only for messages of others that are there, and only for members", async () => {
    const [mine, theirs] = [await say(tisha!, group, "Mine"), await say(rafi!, group, "Theirs")];
    const notice = (await read(tisha!, group)).messages.find(({ kind }) => kind === "notice")!;
    expect((await report(tisha!, mine.id)).status).toBe(403);
    expect((await report(tisha!, notice.id)).status).toBe(404);
    expect((await report(tisha!, randomUUID())).status).toBe(404);
    expect((await report(stranger!, theirs.id)).status).toBe(404);
    await rafi!.send("delete", `/groups/${group}/messages/${theirs.id}`);
    expect((await report(tisha!, theirs.id)).status).toBe(404);
    expect(emails.sent).toHaveLength(0);
  });

  it("has a small limit, and a report over it can come again on the next day", async () => {
    const ids: string[] = [];
    for (let count = 0; count <= limits.reports.max; count++) ids.push((await say(rafi!, group, `Bad ${count}`)).id);
    for (const id of ids.slice(0, -1)) expect((await report(tisha!, id)).status).toBe(200);
    const refused = await report(tisha!, ids.at(-1)!);
    expect([refused.status, refusalOf(refused).message]).toEqual([429, expect.stringContaining("You can report 5 messages a day.")]);
    expect(emails.sent).toHaveLength(limits.reports.max);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * 60 * 60_000 });
    expect((await report(tisha!, ids.at(-1)!)).status).toBe(200);
    vi.useRealTimers();
  });

  it("never takes the emails with codes: all reports of a day fit next to all codes of a day", () => {
    expect(limits.codesOfEverybody.max + limits.reportsOfEverybody.max).toBeLessThan(limits.emailsOfEverybody.max);
    expect(limits.reports.max).toBeLessThan(limits.reportsOfEverybody.max);
  });

  it("can be tried again when the email could not be sent", async () => {
    const { id } = await say(rafi!, group, "Bad");
    const send = vi.spyOn(emails, "send").mockRejectedValueOnce(new Error("Gmail does not answer"));
    expect((await report(tisha!, id)).status).toBe(500);
    send.mockRestore();
    expect((await report(tisha!, id)).status).toBe(200);
    expect(emails.sent).toHaveLength(1);
  });
});

describe("what the person who runs Life Pulse can do by hand", () => {
  const storage = new MemoryFileStorage();
  const doIt = async (...words: string[]) => (await byHand(database, storage, words)).run!();

  it("says first what it does, and changes nothing until then", async () => {
    const { id } = await say(rafi!, group, "Bad");
    for (const words of [["show", group, id], ["delete-message", group, id]]) {
      expect((await byHand(database, storage, words)).description).toEqual(expect.arrayContaining(["Text: Bad", "Photo: no"]));
    }
    expect((await byHand(database, storage, ["lock", await idOf(rafi!)])).description[0]).toBe("Person: Rafi <b> (rafi@example.com)");
    expect((await byHand(database, storage, ["show", group, id])).run).toBeUndefined();
    expect((await byHand(database, storage, [])).description[0]).toContain("delete-message <id of the group> <id of the message>");
    expect(texts(await read(tisha!, group))).toEqual(["Bad"]);
    expect((await rafi!.send("get", "/me")).status).toBe(200);
  });

  it("deletes a message for everybody, with a new change number for the apps", async () => {
    const { id, change } = await say(rafi!, group, "Bad");
    await doIt("delete-message", group, id);
    expect(texts(await read(tisha!, group, `?since=${change}`))).toEqual(["(deleted)"]);
    await expect(byHand(database, storage, ["delete-message", group, id])).rejects.toThrow("deleted before");
    await expect(byHand(database, storage, ["show", randomUUID(), id])).rejects.toThrow("not there");
  });

  it("locks an account: everywhere logged out and no way in, until it is opened again", async () => {
    const id = await idOf(rafi!);
    await doIt("lock", id);
    expect((await rafi!.send("get", "/me")).status).toBe(401);
    const again = await openBrowser(app).send("post", "/auth/sign-in", { email: "rafi@example.com", password: "right password 1" });
    expect([again.status, refusalOf(again).message]).toEqual([403, expect.stringContaining("This account is locked.")]);
    expect((await tisha!.send("get", "/me")).status).toBe(200);
    await doIt("unlock", id);
    expect((await (await signedIn(app, auth, "rafi", openBrowser(app))).send("get", "/me")).status).toBe(200);
    await expect(byHand(database, storage, ["lock", randomUUID()])).rejects.toThrow("Nobody");
  });
});
