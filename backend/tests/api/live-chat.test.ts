import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { channelSchema, inviteSchema, liveEvents, projectSchema, seenSchema, todoSchema, type LiveEvent } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryRealtimeBroadcaster } from "../../src/adapters/memory/realtime-broadcaster.ts";
import { limits } from "../../src/limits/limits.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { RealtimeBroadcaster } from "../../src/ports/realtime-broadcaster.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { openBrowser, openGuestTab, openPhone, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";
import { broadcasterFor, hasRealtimeServer, joinChannel, startLiveProject } from "../helpers/supabase-servers.ts";

type Heard = { event: LiveEvent; data: Record<string, unknown> }[];

let app: INestApplication<Server>;
let auth: MemoryAuthProvider;
let [tisha, rafi, stranger]: Device[] = [];
let group: string;
async function start(live: RealtimeBroadcaster) {
  auth = new MemoryAuthProvider();
  app = await startApp({ database: createMemoryDatabase(), auth, live });
  tisha = await signedIn(app, auth, "tisha");
  rafi = await signedIn(app, auth, "rafi", openPhone(app));
  stranger = await signedIn(app, auth, "stranger");
  group = await makeGroup(tisha, rafi);
}
const channelOf = async (device: Device, id = group) => channelSchema.parse((await device.send("post", `/groups/${id}/channel`)).body).live;
const look = async (device: Device) => seenSchema.parse((await device.send("post", `/groups/${group}/seen`)).body);
const allTold = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();

describe("live messages", () => {
  let live: MemoryRealtimeBroadcaster;
  const saved = structuredClone(limits);
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: noon });
    live = new MemoryRealtimeBroadcaster({ url: "https://project.supabase.co", key: "public key" });
    await start(live);
  });
  afterEach(async () => {
    vi.useRealTimers();
    for (const [name, limit] of Object.entries(saved)) Object.assign(limits[name as keyof typeof limits], limit);
    await app.close();
  });
  /** What an app hears that has this chat on the screen. Everything has to have the form that the apps expect. */
  async function listen(device: Device): Promise<Heard> {
    const heard: Heard = [];
    const channel = (await channelOf(device))!;
    await live.listen(channel.token, channel.channel, (event, data) => {
      liveEvents[event as LiveEvent].parse(data);
      heard.push({ event: event as LiveEvent, data });
    });
    await look(device);
    return heard;
  }

  it("reach everybody who has the chat open, with all that the chat answers too", async () => {
    const heard = await listen(rafi!);
    const message = await say(tisha!, group, "Hello");
    await allTold();
    expect(heard).toEqual([{ event: "message", data: { message, last: message.change } }]);
  });

  it("are only for members, and only for the channel of this group", async () => {
    expect((await stranger!.send("post", `/groups/${group}/channel`)).status).toBe(404);
    expect((await stranger!.send("post", `/groups/${group}/seen`)).status).toBe(404);
    expect((await stranger!.send("post", `/groups/${group}/typing`)).status).toBe(404);
    const other = await makeGroup(stranger!, rafi!);
    const channel = (await channelOf(tisha!))!;
    await expect(live.listen(channel.token, (await channelOf(rafi!, other))!.channel, vi.fn())).rejects.toThrow();
    expect(channel).toMatchObject({ url: "https://project.supabase.co", key: "public key", expiresAt: minutesLater(10).toISOString() });
    expect(channel.channel).toMatch(new RegExp(`^life-pulse:${group}:`));
  });

  it("tell about an edit, a reaction, a ticked card and somebody who joins, and how far the chat is", async () => {
    const first = await say(tisha!, group, "Who has a tent?");
    await say(rafi!, group, "Me", { replyToId: first.id });
    const project = projectSchema.parse((await tisha!.send("post", "/projects", { name: "Trip", groupId: group })).body);
    const todo = todoSchema.parse((await tisha!.send("post", "/todos", { title: "Tickets", projectId: project.id })).body);
    await say(tisha!, group, "", { todoId: todo.id });
    const heard = await listen(rafi!);
    const path = `/groups/${group}/messages/${first.id}`;
    await tisha!.send("patch", path, { text: "Who has two?" });
    await allTold();
    // The reply has changed too, so the app sees that one message is missing, and asks.
    expect(heard).toMatchObject([{ event: "message", data: { message: { text: "Who has two?" } } }]);
    expect(heard[0]!.data.last).toBe((heard[0]!.data.message as { change: number }).change + 1);
    await tisha!.send("put", `${path}/reactions/👍`);
    await tisha!.send("put", `${path}/reactions/👍`);
    await tisha!.send("put", `/todos/${todo.id}/done`, { isDone: true });
    await tisha!.send("put", `/todos/${todo.id}/steps/${todo.id}`, { isDone: true });
    const { code } = (await tisha!.send("put", `/groups/${group}/invite`)).body as { code: string };
    await stranger!.send("post", "/invites/join", { code });
    await allTold();
    expect(heard.map(({ event }) => event)).toEqual(["message", "message", "news", "news"]);
  });

  it("say how far somebody has read, and who is writing, but not more than every 3 seconds", async () => {
    const { number } = await say(tisha!, group, "Hello");
    const heard = await listen(tisha!);
    const rafisId = await idOf(rafi!);
    for (let round = 0; round < 2; round++) await rafi!.send("put", `/groups/${group}/read`, { number });
    for (let round = 0; round < 3; round++) expect((await rafi!.send("post", `/groups/${group}/typing`)).status).toBe(204);
    vi.setSystemTime(noon.getTime() + 3000);
    await rafi!.send("post", `/groups/${group}/typing`);
    await allTold();
    expect(heard).toEqual([
      { event: "read", data: { personId: rafisId, number } },
      { event: "typing", data: { personId: rafisId } },
      { event: "typing", data: { personId: rafisId } },
    ]);
  });

  it("say who else has the chat open, for two minutes", async () => {
    const [tishasId, rafisId] = [await idOf(tisha!), await idOf(rafi!)];
    const message = await say(tisha!, group, "Hello");
    // Both have joined at the same moment here, so their order is not known.
    const reads = expect.arrayContaining([{ personId: tishasId, number: message.number }, { personId: rafisId, number: 1 }]) as unknown;
    expect(await look(tisha!)).toEqual({ online: [], reads, change: message.change, isLive: true, room: { messages: "enough", photos: "enough" } });
    expect((await look(rafi!)).online).toEqual([tishasId]);
    vi.setSystemTime(minutesLater(2));
    expect((await look(rafi!)).online).toEqual([tishasId]);
    vi.setSystemTime(minutesLater(3));
    expect((await look(rafi!)).online).toEqual([]);
  });

  it("are not sent when nobody else looks, so they use up nothing", async () => {
    const send = vi.spyOn(live, "send");
    await say(tisha!, group, "Hello");
    await allTold();
    expect(send).not.toHaveBeenCalled();
    await look(rafi!);
    await say(tisha!, group, "Hello again");
    vi.setSystemTime(minutesLater(5));
    await allTold();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("end at once for somebody who is removed, who leaves, or whose group is deleted", async () => {
    const ways: ((id: string) => Promise<unknown>)[] = [
      (id) => tisha!.send("delete", `/groups/${group}/members/${id}`),
      () => rafi!.send("post", `/groups/${group}/leave`, {}),
      () => tisha!.send("delete", `/groups/${group}`),
      () => rafi!.send("post", "/me/delete", { password: "right password 1" }),
    ];
    for (const end of ways) {
      group = await makeGroup(tisha!, rafi!);
      const heard = await listen(rafi!);
      await look(tisha!);
      const before = (await channelOf(tisha!))!.channel;
      await end(await idOf(rafi!));
      await allTold();
      expect(heard.map(({ event }) => event)).toEqual(["moved"]);
      const now = await tisha!.send("post", `/groups/${group}/channel`);
      if (now.status === 404) continue;
      expect(channelSchema.parse(now.body).live!.channel).not.toBe(before);
      await say(tisha!, group, "Without you");
      await allTold();
      expect(heard).toHaveLength(1);
    }
  });

  it("end for a guest when the visitor leaves the demo", async () => {
    const nadia = openBrowser(app);
    await nadia.send("post", "/demo", {});
    group = await makeGroup(nadia);
    const { code } = inviteSchema.parse((await nadia.send("put", `/groups/${group}/invite`)).body);
    const guest = openGuestTab(app, nadia);
    await guest.send("post", "/demo/join", { code, name: "Sam" });
    const heard = await listen(guest);
    await nadia.send("post", "/auth/sign-out");
    await allTold();
    expect(heard).toEqual([{ event: "moved", data: {} }]);
    expect((await guest.send("post", `/groups/${group}/channel`)).status).toBe(401);
  });

  it("stop at the limit, typing first, and no message is lost", async () => {
    // Each one counts for sending and for two people.
    Object.assign(limits.liveOfPerson, { max: 10 });
    const heard = await listen(rafi!);
    for (let number = 1; number <= 2; number++) await say(tisha!, group, `m${number}`);
    await allTold();
    await tisha!.send("post", `/groups/${group}/typing`);
    await allTold();
    await say(tisha!, group, "m3");
    await allTold();
    await say(tisha!, group, "m4");
    await allTold();
    expect(heard.map(({ event }) => event)).toEqual(["message", "message", "message"]);
    expect(texts(await read(rafi!, group))).toEqual(["m1", "m2", "m3", "m4"]);
    Object.assign(limits.liveOfPerson, { max: 9 - 1 });
    expect([await channelOf(tisha!), (await look(tisha!)).isLive]).toEqual([null, false]);
    expect(await channelOf(rafi!)).not.toBeNull();
    Object.assign(limits.liveOfEverybody, { max: 1 });
    expect(await channelOf(rafi!)).toBeNull();
  });
});

describe("without live messages", () => {
  it("the chat works, and says that it has to ask", async () => {
    await start(new MemoryRealtimeBroadcaster());
    await say(tisha!, group, "Hello");
    expect([await channelOf(rafi!), (await look(rafi!)).isLive]).toEqual([null, false]);
    await rafi!.send("post", `/groups/${group}/typing`);
    await app.close();
  });
});

describe.skipIf(!hasRealtimeServer)("with the real server for live channels", () => {
  it("a message arrives, and nothing after somebody was removed", async () => {
    const project = await startLiveProject();
    await start(broadcasterFor(project.url));
    const heard: string[] = [];
    const { url, token, channel } = (await channelOf(rafi!))!;
    const leave = await vi.waitFor(() => joinChannel(url, token, channel, (event) => heard.push(event)), { timeout: 25_000 });
    await look(rafi!);
    await say(tisha!, group, "Hello ✓ বাংলা");
    await vi.waitFor(() => expect(heard).toEqual(["message"]), 10_000);
    await tisha!.send("delete", `/groups/${group}/members/${await idOf(rafi!)}`);
    await vi.waitFor(() => expect(heard).toEqual(["message", "moved"]), 10_000);
    await look(tisha!);
    await say(tisha!, group, "Without you");
    await allTold();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(heard).toHaveLength(2);
    leave();
    await app.close();
    project.close();
  }, 110_000);
});
