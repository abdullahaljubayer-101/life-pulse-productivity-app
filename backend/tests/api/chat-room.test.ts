import type { Server } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import type { INestApplication } from "@nestjs/common";
import { RealtimeClient } from "@supabase/realtime-js";
import { ApiError, ChatRoom, liveTimes, liveWith, noConnection, reactionEmojis, readAnswer, type AskApi, type ChatRoomParts, type OpenLive, type SavedChat } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryRealtimeBroadcaster } from "../../src/adapters/memory/realtime-broadcaster.ts";
import { limits } from "../../src/limits/limits.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import type { RealtimeBroadcaster } from "../../src/ports/realtime-broadcaster.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import type { Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say } from "../helpers/messages.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";
import { broadcasterFor, hasRealtimeServer, startLiveProject } from "../helpers/supabase-servers.ts";

// The chat of the apps against the real API. So both always fit together.

let app: INestApplication<Server>;
let live: MemoryRealtimeBroadcaster;
let [tisha, rafi]: Device[] = [];
let group: string;
const saved = structuredClone(limits);

let database: Database;
async function start(broadcaster: RealtimeBroadcaster) {
  // These tests do much in a second.
  for (const limit of Object.values(limits)) if (limit.name !== "typing:person") Object.assign(limit, { max: 1_000_000 });
  const auth = new MemoryAuthProvider();
  database = createMemoryDatabase();
  app = await startApp({ database, auth, live: broadcaster });
  [tisha, rafi] = [await signedIn(app, auth, "tisha"), await signedIn(app, auth, "rafi")];
  for (const [device, name] of [[tisha, "Tisha"], [rafi, "Rafi"]] as const) await device.send("patch", "/me", { name });
  group = await makeGroup(tisha, rafi);
}
afterEach(async () => {
  vi.useRealTimers();
  for (const [name, limit] of Object.entries(saved)) Object.assign(limits[name as keyof typeof limits], limit);
  await app.close();
});
/** The clock goes on by seconds, and the API gets a real moment to answer after each. */
async function pass(seconds: number) {
  for (let second = 0; second < seconds; second++) {
    await vi.advanceTimersByTimeAsync(1000);
    await wait(10);
  }
}
const allTold = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();

/** An app on one device. Its internet can be away, and its live channel can lose things. */
async function openApp(device: Device, { chat, more = {} }: { chat?: SavedChat | null; more?: Partial<ChatRoomParts> } = {}) {
  const net = { isOn: true, asked: [] as string[], done: [] as string[], before: (() => undefined) as (route: string) => Promise<void> | undefined, after: (() => undefined) as (route: string) => Promise<void> | undefined, lose: () => false, ends: [] as (() => void)[] };
  const ask: AskApi = async (method, path, schema, body) => {
    const route = `${method} ${path.replace(`/groups/${group}`, "")}`;
    net.asked.push(route);
    await net.before(route);
    if (!net.isOn) throw noConnection();
    const answer = await device.send(method.toLowerCase() as "get", path, body);
    await net.after(route);
    if (!net.isOn) throw noConnection();
    net.done.push(route);
    return readAnswer({ ok: answer.ok, json: () => Promise.resolve(answer.status === 204 ? undefined : answer.body) }, schema);
  };
  const openLive: OpenLive = ({ channel, token }, { onOpen, onEvent, onEnd }) => {
    let close: (() => void) | null = null;
    let isOver = false;
    live
      .listen(token, channel, (event, data) => void (net.isOn && !net.lose() && onEvent(event, data)))
      .then(
        (stop) => {
          if (isOver) return stop();
          close = stop;
          onOpen();
        },
        () => onEnd(),
      );
    net.ends.push(() => !isOver && onEnd());
    return { renew: () => undefined, close: () => ((isOver = true), close?.()) };
  };
  const room = new ChatRoom({ groupId: group, myId: await idOf(device), ask, openLive, saved: chat, ...more });
  const shown = () => room.getState().messages.flatMap(({ kind, text, isDeleted }) => (kind === "notice" ? [] : [isDeleted ? "(deleted)" : text]));
  return { room, net, shown };
}
type App = Awaited<ReturnType<typeof openApp>>;
const isLive = ({ room }: App) => vi.waitFor(() => expect(room.getState()).toMatchObject({ isLive: true, isLoaded: true }));

describe("the chat of two people", () => {
  beforeEach(async () => {
    live = new MemoryRealtimeBroadcaster({ url: "https://project.supabase.co", key: "public key" });
    await start(live);
  });

  it("goes back and forth without another question", async () => {
    const [one, two] = [await openApp(tisha!), await openApp(rafi!)];
    for (const each of [one, two]) each.room.open();
    await Promise.all([isLive(one), isLive(two)]);
    await vi.waitFor(() => expect(one.net.asked.length + two.net.asked.length).toBeGreaterThanOrEqual(8));
    // What they ask at the start is over after a moment.
    await wait(100);
    one.net.asked.length = two.net.asked.length = 0;

    one.room.send({ text: " Hello " });
    expect(one.room.getState().waiting).toMatchObject([{ text: "Hello", problem: null }]);
    await vi.waitFor(() => expect(two.shown()).toEqual(["Hello"]));
    const [hello] = two.room.getState().messages.slice(-1);
    two.room.send({ text: "Hi", replyTo: { id: hello!.id, author: hello!.author, text: hello!.text, hasPhoto: false, isDeleted: false } });
    await vi.waitFor(() => expect(one.shown()).toEqual(["Hello", "Hi"]));
    expect(one.room.getState()).toMatchObject({ waiting: [], messages: expect.arrayContaining([expect.objectContaining({ replyTo: expect.objectContaining({ text: "Hello" }) as unknown })]) as unknown });
    await two.room.react(hello!.id, "👍", true);
    await vi.waitFor(() => expect(one.room.getState().messages.at(-2)!.reactions).toHaveLength(1));
    expect([...one.net.asked, ...two.net.asked].filter((route) => route.startsWith("GET"))).toEqual([]);
    for (const each of [one, two]) each.room.stop();
  });

  it.each(["the live channel", "the answer of the API"])("shows an own message once at every moment when %s is first", async (first) => {
    const one = await openApp(tisha!);
    one.room.open();
    await isLive(one);
    await wait(100);
    const isThere = () => one.room.getState().messages.some(({ text }) => text === "Hello");
    if (first === "the live channel") one.net.after = (route) => (route === "POST /messages" ? vi.waitFor(() => expect(isThere()).toBe(true)) : undefined);
    else one.net.lose = () => true;

    const times: number[] = [];
    one.room.send({ text: "Hello" });
    one.room.subscribe(() => times.push([...one.room.getState().messages, ...one.room.getState().waiting].filter(({ text }) => text === "Hello").length));
    await vi.waitFor(() => expect(one.room.getState().waiting).toEqual([]));
    await vi.waitFor(() => expect(one.net.done).toContain("POST /messages"));
    await wait(50);
    expect(isThere()).toBe(true);
    expect(new Set(times)).toEqual(new Set([1]));
    one.room.stop();
  });

  it("connects only once when it opens, also when the API answers in another order", async () => {
    const one = await openApp(tisha!);
    let answerChannel = () => undefined as void;
    const isLate = new Promise<void>((resolve) => (answerChannel = resolve));
    one.net.before = (route) => (route === "POST /channel" ? isLate : undefined);
    one.room.open();
    await vi.waitFor(() => expect(one.net.done).toContain("POST /seen"));
    await wait(20);
    answerChannel();
    await isLive(one);
    expect(one.net.asked.filter((route) => route === "POST /channel")).toHaveLength(1);
    one.room.stop();
  });

  it("shows who is there, who writes, and how far everybody has read", async () => {
    const [one, two] = [await openApp(tisha!), await openApp(rafi!)];
    const [tishasId, rafisId] = [await idOf(tisha!), await idOf(rafi!)];
    one.room.open();
    await isLive(one);
    await vi.waitFor(() => expect(one.net.asked).toContain("POST /seen"));
    two.room.open();
    await isLive(two);
    await vi.waitFor(() => expect(two.room.getState().online).toEqual([tishasId]));
    for (let letter = 0; letter < 5; letter++) two.room.typing();
    await vi.waitFor(() => expect(one.room.getState().typing).toEqual([rafisId]));
    expect(two.net.asked.filter((route) => route === "POST /typing")).toHaveLength(1);
    two.room.send({ text: "Here" });
    await vi.waitFor(() => expect(one.shown()).toEqual(["Here"]));
    expect(one.room.getState().typing).toEqual([]);
    void one.room.read();
    void one.room.read();
    const { number } = one.room.getState().messages.at(-1)!;
    await vi.waitFor(() => expect(two.room.getState().reads).toContainEqual({ personId: tishasId, number }));
    expect(one.net.asked.filter((route) => route === "PUT /read")).toHaveLength(1);
    for (const each of [one, two]) each.room.stop();
  });

  it("tells only now and then how far somebody has read in a busy chat, and always the last place", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 20 });
    const [one, two] = [await openApp(tisha!), await openApp(rafi!)];
    const told = () => one.net.asked.filter((route) => route === "PUT /read").length;
    const last = () => one.room.getState().messages.at(-1)!.number;
    for (const each of [one, two]) each.room.open();
    await isLive(one);
    await isLive(two);
    one.room.subscribe(() => void one.room.read());
    for (let number = 1; number <= 20; number++) await say(rafi!, group, `Number ${number}`);
    await vi.waitFor(() => expect(one.shown()).toHaveLength(20));
    await pass(liveTimes.read + 1);
    expect(told()).toBeLessThanOrEqual(3);
    const tishasId = await idOf(tisha!);
    await vi.waitFor(() => expect(two.room.getState().reads).toContainEqual({ personId: tishasId, number: last() }));

    // Somebody who closes the chat at once has read it too. Somebody who logs out asks nothing any more.
    await pass(liveTimes.read + 1);
    await say(rafi!, group, "First");
    await vi.waitFor(() => expect(one.shown()).toContain("First"));
    await say(rafi!, group, "Second");
    await vi.waitFor(() => expect(one.shown()).toContain("Second"));
    one.room.close();
    await vi.waitFor(() => expect(two.room.getState().reads).toContainEqual({ personId: tishasId, number: last() }));
    const before = told();
    one.room.stop();
    await pass(liveTimes.read + 1);
    expect(told()).toBe(before);
    two.room.stop();
  });

  it("finds by itself what the live channel has lost", async () => {
    const two = await openApp(rafi!);
    two.room.open();
    await isLive(two);
    let count = 0;
    two.net.lose = () => (count += 1) === 1;
    await say(tisha!, group, "lost");
    await say(tisha!, group, "heard");
    await vi.waitFor(() => expect(two.shown()).toEqual(["lost", "heard"]));
    const first = two.room.getState().messages.find(({ text }) => text === "lost")!;
    await say(tisha!, group, "answer", { replyToId: first.id });
    await tisha!.send("patch", `/groups/${group}/messages/${first.id}`, { text: "found" });
    await vi.waitFor(() => expect(two.room.getState().messages.at(-1)!.replyTo?.text).toBe("found"));
    two.room.stop();
  });

  it("keeps what somebody writes without internet, and sends it once and in order", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 20 });
    const two = await openApp(rafi!);
    two.room.open();
    await isLive(two);
    two.net.isOn = false;
    for (const text of ["one", "two", "three"]) two.room.send({ text });
    await vi.waitFor(() => expect(two.room.getState().waiting).toHaveLength(3));
    await pass(10);
    expect(two.room.getState().waiting.map(({ problem }) => problem)).toEqual([null, null, null]);
    two.net.isOn = true;
    await pass(60);
    await vi.waitFor(() => expect(two.room.getState().waiting).toEqual([]));
    expect(two.shown()).toEqual(["one", "two", "three"]);
    expect((await read(tisha!, group)).messages.filter(({ kind }) => kind === "text")).toHaveLength(3);
    two.room.stop();
  });

  it("goes on at once when the internet is back, also when the old connection still looks alive", async () => {
    const two = await openApp(rafi!);
    two.room.open();
    await isLive(two);
    two.net.isOn = false;
    two.room.send({ text: "later" });
    await vi.waitFor(() => expect(two.room.getState().problem?.code).toBe("no_connection"));
    await say(tisha!, group, "Hello");
    two.net.isOn = true;
    two.room.wake();
    await vi.waitFor(() => expect(two.shown()).toEqual(["Hello", "later"]));
    await isLive(two);
    expect(two.room.getState().problem).toBeNull();
    two.room.stop();
  });

  it("shows a message that the API does not take, and the others go on", async () => {
    const two = await openApp(rafi!);
    two.room.open();
    await isLive(two);
    two.room.send({ text: "x".repeat(1001) });
    two.room.send({ text: "short" });
    await vi.waitFor(() => expect(two.shown()).toEqual(["short"]));
    const [long] = two.room.getState().waiting;
    expect(long!.problem).toBe("A message can have 1000 letters.");
    two.room.tryAgain(long!.id);
    await vi.waitFor(() => expect(two.room.getState().waiting[0]!.problem).not.toBeNull());
    two.room.forget(long!.id);
    expect(two.room.getState().waiting).toEqual([]);
    two.room.stop();
  });

  it("asks every 15 seconds without a live channel, and is live again after that", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 20 });
    const two = await openApp(rafi!);
    two.room.open();
    await isLive(two);
    const listen = vi.spyOn(live, "listen").mockRejectedValue(new Error("MissingPartition"));
    two.net.ends.at(-1)!();
    expect(two.room.getState().isLive).toBe(false);
    await say(tisha!, group, "Hello");
    await pass(liveTimes.ask + 1);
    await vi.waitFor(() => expect(two.shown()).toEqual(["Hello"]));
    expect(listen.mock.calls.length).toBeGreaterThan(2);
    expect(listen.mock.calls.length).toBeLessThan(8);
    listen.mockRestore();
    await pass(60);
    await isLive(two);
    two.room.stop();
  });

  it("is over for somebody who was removed, and hears nothing after that", async () => {
    const onOver = vi.fn();
    const two = await openApp(rafi!, { more: { onOver } });
    two.room.open();
    await isLive(two);
    await tisha!.send("delete", `/groups/${group}/members/${await idOf(rafi!)}`);
    await vi.waitFor(() => expect(two.room.getState().isOver).toBe(true));
    await say(tisha!, group, "Without you");
    await allTold();
    expect([two.shown(), onOver.mock.calls.length]).toEqual([[], 1]);
  });

  it("goes on for everybody else when somebody leaves, and says that the group is another one", async () => {
    const onGroupChanged = vi.fn();
    const one = await openApp(tisha!, { more: { onGroupChanged } });
    one.room.open();
    await isLive(one);
    await rafi!.send("post", `/groups/${group}/leave`, {});
    await vi.waitFor(() => expect(one.room.getState().messages.at(-1)).toMatchObject({ notice: { kind: "left" } }));
    expect(onGroupChanged).toHaveBeenCalled();
    await isLive(one);
    one.room.stop();
  });

  it("loads the past in parts, and keeps a change far above for later", async () => {
    for (let number = 1; number <= 70; number++) await say(tisha!, group, `m${number}`);
    const two = await openApp(rafi!);
    await two.room.catchUp();
    expect([two.shown()[0], two.shown().length, two.room.getState().hasOlder]).toEqual(["m21", 50, true]);
    const [first] = (await read(tisha!, group, "?before=5")).messages.filter(({ text }) => text === "m1");
    await tisha!.send("patch", `/groups/${group}/messages/${first!.id}`, { text: "first" });
    await two.room.catchUp();
    expect(two.shown()[0]).toBe("m21");
    await two.room.loadOlder();
    expect([two.shown()[0], two.shown().length, two.room.getState().hasOlder]).toEqual(["first", 70, false]);
  });

  it("knows when the start of the chat was deleted to make room, also after a live message", async () => {
    for (let number = 1; number <= 8; number++) await say(tisha!, group, `m${number}`);
    const two = await openApp(rafi!);
    await two.room.catchUp();
    expect(two.room.getState().isTrimmed).toBe(false);
    await database.change(group, ({ messages }) => messages.trim(group, { messages: 5, photos: 1 }));
    two.room.open();
    await isLive(two);
    await two.room.catchUp();
    await say(tisha!, group, "live one");
    await vi.waitFor(() => expect(two.shown()).toEqual(["m4", "m5", "m6", "m7", "m8", "live one"]));
    expect(two.room.getState()).toMatchObject({ isTrimmed: true, hasOlder: false });
    two.room.stop();
  });

  it("still loads the past after live messages, also when the app was closed in between", async () => {
    for (let number = 1; number <= 120; number++) await say(tisha!, group, `m${number}`);
    let kept: SavedChat | null = null;
    const two = await openApp(rafi!, { more: { onSave: (chat) => (kept = chat) } });
    two.room.open();
    await isLive(two);
    // What it asks at the start is over after a moment.
    await wait(100);
    two.net.asked.length = 0;
    await say(tisha!, group, "live one");
    await say(tisha!, group, "live two");
    await vi.waitFor(() => expect(two.shown().at(-1)).toBe("live two"));
    expect(two.net.asked.filter((route) => route.startsWith("GET"))).toEqual([]);
    expect([two.shown()[0], two.room.getState().hasOlder]).toEqual(["m71", true]);
    two.room.stop();

    const again = await openApp(rafi!, { chat: structuredClone(kept) });
    expect(again.room.getState().hasOlder).toBe(true);
    for (let part = 0; part < 3; part++) await again.room.loadOlder();
    expect(again.shown()).toEqual([...Array.from({ length: 120 }, (_, index) => `m${index + 1}`), "live one", "live two"]);
    expect(again.room.getState().hasOlder).toBe(false);
    again.room.stop();
  });

  it("starts with what was kept, and asks only for the rest", async () => {
    await say(tisha!, group, "one");
    let kept: SavedChat | null = null;
    const before = await openApp(rafi!, { more: { onSave: (chat) => (kept = chat) } });
    await before.room.catchUp();
    await say(tisha!, group, "two");
    const after = await openApp(rafi!, { chat: structuredClone(kept) });
    expect(after.shown()).toEqual(["one"]);
    await after.room.catchUp();
    expect([after.shown(), after.net.asked]).toEqual([["one", "two"], [`GET /messages?since=${kept!.change}`]]);
  });

  it("looks the same for both after a wild hour, whatever is lost on the way", async () => {
    for (const seed of [1, 2, 3, 4]) {
      let state = seed * 7919;
      const random = (most: number) => (state = (state * 1103515245 + 12345) % 2147483648) % most;
      group = await makeGroup(tisha!, rafi!);
      const apps = [await openApp(tisha!), await openApp(rafi!)];
      for (const each of apps) {
        each.net.lose = () => random(4) === 0;
        each.room.open();
      }
      for (let step = 0; step < 60; step++) {
        const { room, net } = apps[random(2)]!;
        const messages = room.getState().messages.filter(({ kind, isDeleted }) => kind === "text" && !isDeleted);
        const one = messages[random(messages.length || 1)];
        const what = random(9);
        const ignore = (error: unknown) => expect(error).toBeInstanceOf(ApiError);
        if (what < 4 || !one) room.send({ text: `s${step}`, replyTo: what === 0 && one ? { id: one.id, author: one.author, text: one.text, hasPhoto: false, isDeleted: false } : null });
        else if (what === 4) await room.edit(one.id, `e${step}`).catch(ignore);
        else if (what === 5) await room.remove(one.id).catch(ignore);
        else if (what === 6) await room.react(one.id, reactionEmojis[random(6)]!, random(3) > 0).catch(ignore);
        else if (what === 7) net.isOn = !net.isOn;
        else void room.read();
        if (random(3) === 0) await new Promise((resolve) => setTimeout(resolve, random(5)));
      }
      for (const { room, net } of apps) {
        net.isOn = true;
        net.lose = () => false;
        await vi.waitFor(async () => {
          await room.sendWaiting();
          expect(room.getState().waiting).toEqual([]);
        });
      }
      await allTold();
      const truth = await read(tisha!, group, "?since=0");
      for (const { room } of apps) {
        await room.catchUp();
        const { messages, hasOlder, change } = room.getState();
        const loaded = truth.messages.sort((a, b) => a.number - b.number).filter(({ number }) => !hasOlder || number >= messages[0]!.number);
        expect({ messages, change }, `life ${seed}`).toEqual({ messages: loaded, change: truth.change });
        room.stop();
      }
    }
  });
});

describe.skipIf(!hasRealtimeServer)("with the package and the real server of Supabase", () => {
  it("a message, a new pass and the end of a membership arrive", async () => {
    const project = await startLiveProject();
    await start(broadcasterFor(project.url));
    const two = await openApp(rafi!, { more: { openLive: liveWith(RealtimeClient) } });
    two.room.open();
    await vi.waitFor(() => expect(two.room.getState().isLive).toBe(true), 25_000);
    await say(tisha!, group, "Hello");
    await vi.waitFor(() => expect(two.shown()).toEqual(["Hello"]), 10_000);
    await tisha!.send("delete", `/groups/${group}/members/${await idOf(rafi!)}`);
    await vi.waitFor(() => expect(two.room.getState().isOver).toBe(true), 10_000);
    project.close();
  }, 110_000);
});
