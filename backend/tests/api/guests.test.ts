import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  groupPageSchema, groupsSchema, inviteSchema, joinedDemoSchema, mostGuests, newId, projectPageSchema, projectSchema, sessionSchema, todoSchema, type Profile,
} from "@life-pulse/shared";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { openBrowser, openGuestTab, openPhone, refusalOf, type Browser, type Device } from "../helpers/devices.ts";
import { makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { aPhoto } from "../helpers/photos.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// Somebody opens the link of a demo and chats with the visitor, without an account.

let app: INestApplication<Server>;
let auth: MemoryAuthProvider;
let nadia: Browser;
let group: string;
let code: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  auth = new MemoryAuthProvider();
  app = await startApp({ database: createMemoryDatabase(), auth });
  nadia = openBrowser(app);
  await nadia.send("post", "/demo", {});
  group = await makeGroup(nadia);
  code = await linkOf(nadia, group);
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const linkOf = async (device: Device, id: string) => inviteSchema.parse((await device.send("put", `/groups/${id}/invite`)).body).code;
const join = (guest: Device, name = "Sam", link = code) => guest.send("post", "/demo/join", { code: link, name });
/** A guest in a browser of their own. */
async function aGuest(name = "Sam"): Promise<Browser> {
  const guest = openGuestTab(app, openBrowser(app));
  expect(joinedDemoSchema.parse((await join(guest, name)).body)).toEqual({ groupId: group });
  return guest;
}
const profileOf = async (device: Device): Promise<Profile | null> => sessionSchema.parse((await device.send("get", "/session")).body).profile;
const nameOf = async (device: Device) => (await profileOf(device))?.name ?? null;
const pageOf = async (device: Device, id = group) => groupPageSchema.parse((await device.send("get", `/groups/${id}`)).body);
const membersOf = async (device: Device, id = group) => (await pageOf(device, id)).group.members.map(({ name, kind }) => `${name} ${kind}`).sort();
const aProject = async () => projectSchema.parse((await nadia.send("post", "/projects", { name: "Party", groupId: group })).body).id;

describe("the link of a demo", () => {
  it("lets somebody in with a name only, until the demo ends", async () => {
    vi.setSystemTime(minutesLater(60));
    const guest = await aGuest();
    expect(await profileOf(guest)).toMatchObject({ name: "Sam", demo: { endsAt: minutesLater(24 * 60).toISOString(), isGuest: true } });
    expect(await membersOf(nadia)).toEqual(["Nadia person", "Sam guest"]);
    await say(guest, group, "Hello Nadia");
    await say(nadia, group, "Hello Sam");
    expect([texts(await read(nadia, group)), texts(await read(guest, group))]).toEqual([["Hello Nadia", "Hello Sam"], ["Hello Nadia", "Hello Sam"]]);

    vi.setSystemTime(minutesLater(24 * 60));
    expect(await profileOf(guest)).toBeNull();
  });

  it("opens a second person in the same browser, and the first one stays", async () => {
    const tab = openGuestTab(app, nadia);
    await join(tab);
    expect([await nameOf(nadia), await nameOf(tab)]).toEqual(["Nadia", "Sam"]);

    const real = await signedIn(app, auth, "tisha", openBrowser(app)) as Browser;
    const other = openGuestTab(app, real);
    await join(other, "Tisha as a guest");
    expect([await nameOf(real), await nameOf(other)]).toEqual(["tisha", "Tisha as a guest"]);
    expect(groupsSchema.parse((await real.send("get", "/groups")).body).groups.some(({ id }) => id === group)).toBe(false);
  });

  it("opens the same guest again, and another link takes the place", async () => {
    const guest = await aGuest();
    const { id } = (await profileOf(guest))!;
    await join(guest, "Another name");
    expect(await profileOf(guest)).toMatchObject({ id, name: "Sam" });
    expect(await membersOf(nadia)).toHaveLength(2);

    const second = await makeGroup(nadia);
    await join(guest, "Sam again", await linkOf(nadia, second));
    expect(await nameOf(guest)).toBe("Sam again");
    expect([await membersOf(nadia), await membersOf(nadia, second)]).toEqual([["Nadia person"], ["Nadia person", "Sam again guest"]]);
  });

  it(`has room for ${mostGuests} guests in one visit, in all its groups together`, async () => {
    for (let count = 0; count < mostGuests; count++) await aGuest(`Guest ${count}`);
    const link = await linkOf(nadia, await makeGroup(nadia));
    expect(refusalOf(await join(openGuestTab(app, openBrowser(app)), "Too many", link))).toMatchObject({ code: "not_allowed", message: "A demo has room for 5 guests, and they were all here already." });
  });

  it("works only in the tab of a guest, and only for a demo", async () => {
    // The answer would log out the main person of this browser.
    expect(refusalOf(await join(nadia)).message).toContain("open its link in a browser");
    expect(await nameOf(nadia)).toBe("Nadia");
    expect(refusalOf(await join(openPhone(app))).message).toContain("open its link in a browser");
    const tisha = await signedIn(app, auth, "tisha");
    expect(refusalOf(await tisha.send("post", "/invites/join", { code })).message).toContain("open its link in a browser");

    const realLink = await linkOf(tisha, await makeGroup(tisha));
    expect(refusalOf(await join(openGuestTab(app, openBrowser(app)), "Sam", realLink)).message).toBe("To join this group, log in or make an account.");
    expect(refusalOf(await join(openGuestTab(app, openBrowser(app)), "Sam", "ABCDE-23456")).code).toBe("not_found");
    expect(refusalOf(await join(openGuestTab(app, openBrowser(app)), "  ")).fields).toEqual({ name: "Please enter your name." });
  });
});

describe("a guest", () => {
  it("uses only what belongs to the group, whatever routes there are", async () => {
    const guest = await aGuest();
    const docs = (await request(app.getHttpServer()).get("/api/docs-json")).body as { paths: Record<string, object> };
    const open: string[] = [];
    for (const [path, methods] of Object.entries(docs.paths)) {
      for (const method of Object.keys(methods) as Parameters<Device["send"]>[0][]) {
        const address = path.replace(/^\/api/, "").replace("{code}", code).replace("{emoji}", encodeURIComponent("👍")).replace("{month}", "2027-01").replace(/\{\w+\}/g, newId());
        // These two end the session or are only for somebody without one.
        if (/^\/(auth|tasks)\//.test(address)) continue;
        const answer = await guest.send(method, address, {});
        if (answer.status === 403 && refusalOf(answer).code === "demo_limited") continue;
        open.push(`${method} ${path.replace(/^\/api/, "")}`);
      }
    }
    expect(open.sort()).toMatchInlineSnapshot(`
      [
        "delete /groups/{id}/messages/{messageId}",
        "delete /groups/{id}/messages/{messageId}/reactions/{emoji}",
        "delete /todos/{id}",
        "delete /todos/{id}/done",
        "get /chats",
        "get /groups",
        "get /groups/{id}",
        "get /groups/{id}/messages",
        "get /groups/{id}/photos/{photoId}",
        "get /health",
        "get /invites/{code}",
        "get /projects",
        "get /projects/{id}",
        "get /session",
        "get /todos",
        "get /todos/{id}",
        "patch /groups/{id}/messages/{messageId}",
        "patch /todos/{id}",
        "patch /todos/{id}/steps/{stepId}",
        "post /demo/join",
        "post /groups/{id}/channel",
        "post /groups/{id}/messages",
        "post /groups/{id}/messages/{messageId}/report",
        "post /groups/{id}/photos",
        "post /groups/{id}/sample-answer",
        "post /groups/{id}/seen",
        "post /groups/{id}/typing",
        "post /todos",
        "put /groups/{id}/messages/{messageId}/reactions/{emoji}",
        "put /groups/{id}/read",
        "put /todos/{id}/done",
      ]
    `);
  });

  it("writes, sends a photo and reacts like everybody in the group", async () => {
    const guest = await aGuest();
    const { id } = await say(nadia, group, "Who comes?");
    expect((await guest.send("put", `/groups/${group}/messages/${id}/reactions/${encodeURIComponent("👍")}`)).status).toBe(200);
    expect((await guest.sendPhoto(`/groups/${group}/photos`, await aPhoto(), { text: "Me" })).status).toBe(201);
    expect(texts(await read(nadia, group))).toEqual(["Who comes?", "Me"]);
  });

  it("sees the shared projects, adds to-dos there and ticks them, and has nothing else", async () => {
    const guest = await aGuest();
    const projectId = await aProject();
    const added = todoSchema.parse((await guest.send("post", "/todos", { title: "Buy cake", projectId })).body);
    expect((await guest.send("put", `/todos/${added.id}/done`)).status).toBe(200);
    const { todos } = projectPageSchema.parse((await nadia.send("get", `/projects/${projectId}`)).body);
    expect(todos.map(({ title, completedAt }) => [title, completedAt !== null])).toEqual([["Buy cake", true]]);

    expect(refusalOf(await guest.send("post", "/todos", { title: "My own" })).fields).toEqual({ projectId: "Please choose a project of this group." });
    const own = projectSchema.parse((await nadia.send("post", "/projects", { name: "Only mine" })).body).id;
    expect((await guest.send("get", `/projects/${own}`)).status).toBe(404);
    expect(refusalOf(await guest.send("patch", `/projects/${projectId}`, { name: "Mine now" })).code).toBe("demo_limited");
  });

  it("does not see the link and cannot make one", async () => {
    const guest = await aGuest();
    expect(await pageOf(guest)).toMatchObject({ invite: null, canInvite: false });
    expect(refusalOf(await guest.send("put", `/groups/${group}/invite`)).code).toBe("demo_limited");
  });

  it("shares the limits of the visit", async () => {
    const guest = await aGuest();
    const projectId = await aProject();
    for (let count = 0; count < 58; count++) expect((await nadia.send("post", "/todos", { title: `To-do ${count}`, projectId })).status).toBe(201);
    expect(refusalOf(await guest.send("post", "/todos", { title: "One more", projectId })).message).toContain("A demo visit has room for 60 new things.");
  });

  it("leaves the group and ends the own session, but not the demo", async () => {
    const guest = await aGuest();
    await say(guest, group, "Bye");
    expect((await guest.send("post", "/auth/sign-out")).body).toEqual({ done: true });
    expect([await nameOf(guest), await nameOf(nadia), guest.cookies.size]).toEqual([null, "Nadia", 0]);
    expect(await membersOf(nadia)).toEqual(["Nadia person"]);
    const { messages } = await read(nadia, group);
    expect(messages.map(({ author, text, notice }) => [author?.name, notice?.kind ?? text])).toEqual([["Nadia", "made"], ["Sam", "joined"], ["Sam", "Bye"], ["Sam", "left"]]);
  });

  it("is out when the visitor leaves the demo", async () => {
    const guest = await aGuest();
    await nadia.send("post", "/auth/sign-out");
    expect(await profileOf(guest)).toBeNull();
  });

  it("cannot come back after the owner has removed them, before the owner allows it", async () => {
    const guest = await aGuest();
    const { id } = (await profileOf(guest))!;
    await nadia.send("delete", `/groups/${group}/members/${id}`);
    expect((await guest.send("get", `/groups/${group}`)).status).toBe(404);
    expect(refusalOf(await join(guest)).message).toContain("The owner has removed you from this group.");
    await nadia.send("delete", `/groups/${group}/removed/${id}`);
    await join(guest);
    expect([await membersOf(nadia), (await profileOf(guest))!.id]).toEqual([["Nadia person", "Sam guest"], id]);
  });
});
