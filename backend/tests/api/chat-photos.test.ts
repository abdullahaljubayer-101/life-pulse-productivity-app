import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { messageSchema, photoLinkSchema, seenSchema } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import { limits, maxDatabaseSize, maxPhotoStorage } from "../../src/limits/limits.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { aPhoto } from "../helpers/photos.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;
let database: Database;
let files: MemoryFileStorage;
let [tisha, rafi, stranger]: Device[] = [];
let group: string;
let photo: Uint8Array;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  [database, files] = [createMemoryDatabase(), new MemoryFileStorage()];
  const auth = new MemoryAuthProvider();
  app = await startApp({ database, auth, files });
  tisha = await signedIn(app, auth, "tisha");
  rafi = await signedIn(app, auth, "rafi", openPhone(app));
  stranger = await signedIn(app, auth, "stranger");
  group = await makeGroup(tisha, rafi);
  photo = await aPhoto("jpeg", 300, 200);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await app.close();
});
const send = (device: Device, fields: Record<string, string> = {}) => device.sendPhoto(`/groups/${group}/photos`, photo, fields);
const sent = async (device: Device, fields?: Record<string, string>) => messageSchema.parse((await send(device, fields)).body);
const link = (device: Device, id: string, inGroup = group) => device.send("get", `/groups/${inGroup}/photos/${id}`);
const inStorage = async (id: string) => {
  await app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();
  return (await files.read(`photos/${id}`)) !== null;
};

describe("a photo in the chat", () => {
  it("is there for every member, smaller and turned, with an optional text", async () => {
    const first = await say(rafi!, group, "Where are you?");
    const message = await sent(tisha!, { text: " Here ", replyToId: first.id });
    expect(message).toMatchObject({ kind: "text", text: "Here", photo: { width: 200, height: 300 }, replyTo: { id: first.id } });
    expect((await sent(tisha!)).text).toBe("");
    const answer = photoLinkSchema.parse((await link(rafi!, message.photo!.id)).body);
    expect(answer.url).toMatch(/^data:image\/webp;base64,/);
    expect(answer.expiresAt).toBe(minutesLater(5).toISOString());
    expect((await say(rafi!, group, "Nice", { replyToId: message.id })).replyTo).toMatchObject({ hasPhoto: true });
  });

  it("opens only for members of its own group", async () => {
    const { id } = (await sent(tisha!)).photo!;
    const other = await makeGroup(stranger!, tisha!);
    const answers = [await link(stranger!, id), await link(openBrowser(app), id), await link(stranger!, id, other), await link(tisha!, id, other), await link(tisha!, randomUUID())];
    expect(answers.map(({ status }) => status)).toEqual([404, 401, 404, 404, 404]);
    expect((await send(stranger!)).status).toBe(404);
  });

  it("does not open any more for somebody who was removed, with a link for 5 minutes at most", async () => {
    const temporaryLink = vi.spyOn(files, "temporaryLink");
    const { id } = (await sent(tisha!)).photo!;
    await link(rafi!, id);
    expect(temporaryLink).toHaveBeenCalledWith(`photos/${id}`, 300);
    await tisha!.send("delete", `/groups/${group}/members/${await idOf(rafi!)}`);
    expect((await link(rafi!, id)).status).toBe(404);
    expect((await link(tisha!, id)).status).toBe(200);
  });

  it("is stored and counted once, also when the app sends it again", async () => {
    Object.assign(limits.photosOfPerson, { max: 1 });
    try {
      const id = randomUUID();
      const first = await sent(tisha!, { id });
      expect(await sent(tisha!, { id })).toEqual(first);
      expect(refusalOf(await send(tisha!)).code).toBe("too_many_requests");
      expect(refusalOf(await send(rafi!, { id })).code).toBe("not_found");
      expect((await read(rafi!, group)).messages.filter((one) => one.photo)).toHaveLength(1);
    } finally {
      Object.assign(limits.photosOfPerson, { max: 30 });
    }
  });

  it("goes from the storage with its message, its group or its author", async () => {
    const [one, two, three] = [await sent(rafi!), await sent(rafi!), await sent(tisha!)];
    await rafi!.send("delete", `/groups/${group}/messages/${one.id}`);
    expect([await inStorage(one.photo!.id), await inStorage(two.photo!.id)]).toEqual([false, true]);
    await rafi!.send("post", "/me/delete", { password: "right password 1" });
    expect([await inStorage(two.photo!.id), await inStorage(three.photo!.id)]).toEqual([false, true]);
    await tisha!.send("delete", `/groups/${group}`);
    expect(await inStorage(three.photo!.id)).toBe(false);
  });

  it("has to be a photo", async () => {
    const answer = await tisha!.sendPhoto(`/groups/${group}/photos`, new TextEncoder().encode("<script>"));
    expect(refusalOf(answer).fields).toEqual({ photo: "This file cannot be used. Please choose a JPEG, PNG or WebP photo." });
    expect((await send(tisha!, { text: "x".repeat(1001) })).status).toBe(400);
    expect((await tisha!.send("post", `/groups/${group}/photos`, {})).status).toBe(400);
  });
});

describe("when the free services are nearly full", () => {
  const look = async () => seenSchema.parse((await tisha!.send("post", `/groups/${group}/seen`)).body).room;
  const later = () => vi.setSystemTime(Date.now() + 61_000);

  it("the chat says so first, and then refuses only new messages", async () => {
    await say(tisha!, group, "Hello");
    const size = vi.spyOn(database, "size").mockResolvedValue(maxDatabaseSize * 0.89);
    later();
    expect(await look()).toEqual({ messages: "enough", photos: "enough" });
    size.mockResolvedValue(maxDatabaseSize * 0.9);
    later();
    expect((await look()).messages).toBe("little");
    await say(tisha!, group, "Still works");
    size.mockResolvedValue(maxDatabaseSize);
    later();
    expect((await look()).messages).toBe("none");
    for (const answer of [await tisha!.send("post", `/groups/${group}/messages`, { text: "No" }), await send(tisha!)]) {
      expect(refusalOf(answer)).toMatchObject({ code: "unavailable", message: "Our free database is full, so nobody can send new messages right now. Everything else still works." });
    }
    expect(texts(await read(rafi!, group))).toEqual(["Hello", "Still works"]);
    expect((await tisha!.send("post", "/todos", { title: "Buy milk" })).status).toBe(201);
    size.mockResolvedValue(0);
    later();
    await say(tisha!, group, "Back");
  });

  it("the same for photos, and texts still go", async () => {
    const size = vi.spyOn(database.repositories.files, "totalSize").mockResolvedValue(maxPhotoStorage * 0.95);
    expect(await look()).toEqual({ messages: "enough", photos: "little" });
    size.mockResolvedValue(maxPhotoStorage);
    later();
    expect((await look()).photos).toBe("none");
    expect(refusalOf(await send(tisha!)).message).toBe("Our free storage for photos is full, so nobody can add new photos right now. Everything else still works.");
    await say(tisha!, group, "Hello");
  });
});
