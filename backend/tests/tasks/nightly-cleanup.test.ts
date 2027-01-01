import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { Logger, type INestApplication } from "@nestjs/common";
import { groupsSchema, type Change, type SyncAnswer } from "@life-pulse/shared";
import { sql, type Kysely } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import { mostInChat } from "../../src/limits/limits.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { createPgliteKysely } from "../helpers/databases.ts";
import { openBrowser, openGuestTab, openPhone, WhoController, type Device } from "../helpers/devices.ts";
import { makeGroup } from "../helpers/groups.ts";
import { read, say } from "../helpers/messages.ts";
import { OfflinePhone } from "../helpers/offline-phone.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { aPhoto } from "../helpers/photos.ts";
import { startApp } from "../helpers/start-app.ts";

const cronSecret = "a-secret-that-only-vercel-knows";
const password = "right password 1";
const day = 24 * 60;

let db: Kysely<Tables>;
let database: Database;
let auth: MemoryAuthProvider;
let files: MemoryFileStorage;
let app: INestApplication<Server>;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  vi.spyOn(Logger.prototype, "log").mockReturnValue();
  db = createPgliteKysely();
  await migrateToLatest(db);
  [database, auth, files] = [createPostgresDatabase(db), new MemoryAuthProvider(), new MemoryFileStorage()];
  app = await startApp({ controllers: [WhoController], database, auth, files, settings: { cronSecret } });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

const backgroundIsDone = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();
const runNightly = (authorization = `Bearer ${cronSecret}`) =>
  request(app.getHttpServer()).get("/api/tasks/nightly").set({ Authorization: authorization });

/** Every row of every table, and every stored photo. The table that remembers the runs is not a part of it. */
async function everything() {
  const { rows: tables } = await sql<{ name: string }>`
    select table_name as name from information_schema.tables
    where table_schema = 'life_pulse' and table_name not like 'kysely_%' and table_name <> 'task_runs'`.execute(db);
  const content: Record<string, string[]> = {};
  for (const { name } of tables) {
    const { rows } = await sql.raw(`select * from life_pulse.${name}`).execute(db);
    content[name] = rows.map((row) => JSON.stringify(row)).sort();
  }
  content.photos = [...(files as unknown as { files: Map<string, unknown> }).files.keys()].sort();
  return content;
}

/** Uses everything that there is. Each new part of the app belongs in here. */
async function useEverything(device: Device) {
  await device.send("patch", "/me", { theme: "dark", currency: "EUR" });
  await device.upload("/me/photo", await aPhoto("jpeg", 80, 80));
  await device.upload("/me/photo", await aPhoto("png", 80, 80));
  await device.send("get", "/me/export");

  const { body: project } = (await device.send("post", "/projects", { name: "Own project", deadline: "2027-02-01" })) as { body: { id: string } };
  const { body: category } = (await device.send("post", "/categories", { name: "Own category" })) as { body: { id: string } };
  const repeat = { every: "day", until: null };
  const todo = { title: "Own to-do", dueDay: "2027-01-10", projectId: project.id, categoryId: category.id, repeat, steps: [{ title: "Own step" }] };
  const { body: added } = (await device.send("post", "/todos", todo)) as { body: { id: string } };
  await device.send("put", `/todos/${added.id}/done`);

  const { body: habit } = (await device.send("post", "/habits", { name: "Own habit", goal: 8 })) as { body: { id: string } };
  await device.send("post", `/habits/${habit.id}/days/2027-01-10/taps`, { tapId: randomUUID(), add: 1 });
  const { body: food } = (await device.send("post", "/categories", { name: "Own food", kind: "spending" })) as { body: { id: string } };
  const lunch = { kind: "spending", amount: 500, currency: "EUR", day: "2027-01-10", categoryId: food.id };
  await device.send("post", "/money/entries", lunch);
  await device.send("put", "/money/budgets/2027-01", { amount: 5000, currency: "EUR" });

  const group = await makeGroup(device);
  const { body: shared } = (await device.send("post", "/projects", { name: "Shared project", groupId: group })) as { body: { id: string } };
  const { body: given } = (await device.send("post", "/todos", { title: "Shared to-do", projectId: shared.id, steps: [{ title: "Shared step" }] })) as { body: { id: string } };
  const { id: message } = await say(device, group, "Own message");
  await say(device, group, "Own answer", { replyToId: message });
  await say(device, group, "", { todoId: given.id });
  await device.sendPhoto(`/groups/${group}/photos`, await aPhoto("jpeg", 80, 80), { text: "Own photo" });
  await device.send("put", `/groups/${group}/messages/${message}/reactions/${encodeURIComponent("👍")}`);
  const { groups } = groupsSchema.parse((await device.send("get", "/groups")).body);
  const sample = groups.flatMap(({ members }) => members).find(({ kind }) => kind === "sample")!;
  expect((await device.send("put", `/blocks/${sample.id}`)).status).toBe(200);

  const phone = new OfflinePhone(device);
  phone.do("category.add", { name: "From the phone" });
  const gone = phone.do("todo.add", { title: "Goes again" });
  await phone.sync();
  await device.send("delete", `/todos/${gone}`);
}

async function realPerson(name: string, device: Device) {
  auth.addLogin(`${name}@example.com`, password, true);
  await device.send("post", "/auth/sign-in", { email: `${name}@example.com`, password });
  await useEverything(device);
  await device.send("post", "/auth/forgot", { email: `${name}@example.com` });
}

async function visitor(device: Device) {
  await device.send("post", "/demo", {});
  await useEverything(device);
}

/** The same four for everybody. */
const samplePeople = 4;

describe("the nightly cleanup", () => {
  it("removes everything of ended visits, and changes nothing of real people and open visits", async () => {
    const old = openBrowser(app);
    await visitor(old);
    await visitor(openPhone(app));
    // A visitor who has left the page open for longer than the visit.
    vi.setSystemTime(minutesLater(day + 1));
    await backgroundIsDone();
    const ofOldVisits = await everything();
    expect(ofOldVisits.users).toHaveLength(2 + samplePeople);

    const [tisha, rafi, nadia] = [openBrowser(app), openPhone(app), openPhone(app)];
    await realPerson("tisha", tisha);
    await realPerson("rafi", rafi);
    // Without a new visit, which would remove the old ones already.
    await backgroundIsDone();
    vi.spyOn(database.repositories.visits, "removeEnded").mockResolvedValueOnce(0);
    await visitor(nadia);
    await backgroundIsDone();
    vi.restoreAllMocks();
    vi.spyOn(Logger.prototype, "log").mockReturnValue();

    const before = await everything();
    expect([before.visits!.length, before.users!.length, before.photos!.length]).toEqual([3, 5 + samplePeople, 5 * 2]);
    // Each of the five has the samples, with the ones in two groups, an own to-do and the one that comes after it.
    expect([before.todos!.length, before.projects!.length, before.categories!.length]).toEqual([5 * (27 + 8 + 1), 5 * (3 + 2 + 1), 5 * 13]);
    expect([before.groups!.length, before.group_members!.length, before.messages!.length]).toEqual([5 * (2 + 1), 5 * (5 + 4 + 1), 5 * (10 + 5 + 6)]);
    expect([before.group_invites!.length, before.blocks!.length]).toEqual([5, 5]);
    // The samples are in taka, and everybody has changed the currency.
    expect([before.habits!.length, before.money_entries!.length, before.budgets!.length]).toEqual([5 * 4, 5 * 40, 5 * 2]);
    expect(before.habit_days!.length).toBe(5 * (33 + 12 + 13 + 1));
    expect([before.sync_changes!.length, before.sync_deletions!.length, before.sync_counters!.length]).toEqual([5 * 2, 5, 5 * 4]);
    // Limits that are over may go too.
    const now = new Date();
    const isOver = (row: string) => {
      const { expires_at } = JSON.parse(row) as { expires_at?: string };
      return expires_at !== undefined && new Date(expires_at) <= now;
    };
    // The sample people are the same ones for all visits, so they stay.
    const sampleIds = before.users!.map((row) => JSON.parse(row) as { id: string; kind: string }).flatMap(({ id, kind }) => (kind === "sample" ? [id] : []));
    const isOfSamples = (row: string) => sampleIds.some((id) => row.startsWith(`{"id":"${id}"`));
    const expected = Object.fromEntries(
      Object.entries(before).map(([table, rows]) => [
        table,
        rows.filter((row) => (!ofOldVisits[table]?.includes(row) || isOfSamples(row)) && (table === "photos" || !isOver(row))),
      ]),
    );

    expect((await runNightly().expect(200)).body).toEqual({ ran: true });
    expect(await everything()).toEqual(expected);
    expect([await tisha.who(), await rafi.who(), await nadia.who(), await old.who()]).toEqual(["tisha", "rafi", "Nadia", null]);

    // Vercel can start it twice.
    expect((await runNightly().expect(200)).body).toEqual({ ran: false });
    expect(await everything()).toEqual(expected);
  });

  it("removes the guests with their visit, and the links that are over", async () => {
    const nadia = openBrowser(app);
    await nadia.send("post", "/demo", {});
    const group = await makeGroup(nadia);
    const guest = openGuestTab(app, nadia);
    const { body: invite } = (await nadia.send("put", `/groups/${group}/invite`)) as { body: { code: string } };
    expect((await guest.send("post", "/demo/join", { code: invite.code, name: "Sam" })).status).toBe(200);
    await say(guest, group, "Hello");
    const tisha = openBrowser(app);
    await realPerson("tisha", tisha);
    expect((await everything()).group_invites).toHaveLength(2);

    vi.setSystemTime(minutesLater(8 * day));
    await runNightly().expect(200);
    const left = await everything();
    expect(left.users!.map((row) => (JSON.parse(row) as { kind: string }).kind).sort()).toEqual(["real", ...Array<string>(samplePeople).fill("sample")]);
    expect([left.visits, left.group_invites]).toEqual([[], []]);
    expect(left.groups).toHaveLength(3);
  });

  it("keeps the newest messages and photos of a group, and the chat says so", async () => {
    const saved = { ...mostInChat };
    Object.assign(mostInChat, { messages: 4, photos: 1 });
    try {
      const device = openBrowser(app);
      await realPerson("tisha", device);
      const group = await makeGroup(device);
      for (const text of ["one", "two", "three"]) await say(device, group, text);
      for (const text of ["first photo", "second photo"]) await device.sendPhoto(`/groups/${group}/photos`, await aPhoto("jpeg", 80, 80), { text });
      await backgroundIsDone();
      const photos = (await everything()).photos!.length;
      expect((await read(device, group)).firstNumber).toBe(1);

      await runNightly().expect(200);
      const chat = await read(device, group);
      expect(chat).toMatchObject({ firstNumber: 3, hasMore: false });
      expect(chat.messages.map(({ text, photo }) => [text, photo !== null])).toEqual([["two", false], ["three", false], ["first photo", false], ["second photo", true]]);
      expect((await everything()).photos).toHaveLength(photos - 1);
    } finally {
      Object.assign(mostInChat, saved);
    }
  });

  it("makes up for nights that were missed", async () => {
    for (let count = 0; count < 3; count++) {
      vi.setSystemTime(minutesLater(count * 60));
      await visitor(openBrowser(app));
    }
    await runNightly().expect(200);
    expect((await everything()).visits).toHaveLength(3);
    vi.setSystemTime(minutesLater(5 * day));
    expect((await runNightly().expect(200)).body).toEqual({ ran: true });
    const left = await everything();
    expect([left.visits, left.sessions, left.files, left.file_removals, left.photos]).toEqual([[], [], [], [], []]);
    // The sample people are for everybody, so they stay.
    expect(left.users).toHaveLength(samplePeople);
    expect([left.groups, left.group_members, left.messages, left.reactions]).toEqual([[], [], [], []]);
    expect([left.categories, left.projects, left.todos, left.todo_steps]).toEqual([[], [], [], []]);
    expect([left.habits, left.habit_days, left.money_entries, left.budgets]).toEqual([[], [], [], []]);
    expect([left.sync_changes, left.sync_deletions, left.sync_counters]).toEqual([[], [], []]);
  });

  it("forgets the changes of a phone only when they are too old to come again", async () => {
    const device = openPhone(app);
    await realPerson("tisha", device);
    const phone = new OfflinePhone(device);
    await phone.sync();
    const water = phone.do("habit.add", { name: "Water", goal: 8 });
    phone.do("habit.tap", { day: "2027-01-10", add: 1 }, water);
    const [add, tap] = phone.waiting as [Change, Change];
    await phone.sync();
    const before = await everything();

    const sendAgain = async () => (await phone.ask([add, tap])).body as SyncAnswer;
    for (const [days, remembered, results] of [
      [59, before.sync_changes!.length, ["saved", "saved"]],
      // Too old for a new change, but the API still knows that it has counted.
      [61, before.sync_changes!.length, ["saved", "saved"]],
      [69, before.sync_changes!.length, ["saved", "saved"]],
      [71, 0, ["refused"]],
    ] as const) {
      vi.setSystemTime(minutesLater(days * day));
      await device.send("post", "/auth/sign-in", { email: "tisha@example.com", password });
      expect((await runNightly().expect(200)).body).toEqual({ ran: true });
      expect((await everything()).sync_changes).toHaveLength(remembered);
      expect((await sendAgain()).results.map(({ result }) => result)).toEqual(results);
    }
    await phone.sync();
    expect(phone.saved.habitDays.get(water)!.get("2027-01-10")!.count).toBe(1);

    // The mark of the deleted to-do is gone too, so a phone that knows less than this starts again.
    expect((await everything()).sync_deletions).toEqual([]);
    expect(((await phone.ask([], "1")).body as SyncAnswer).isWhole).toBe(true);
  });

  it("runs again when a part of it has failed, and does the rest anyway", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    await visitor(openBrowser(app));
    vi.setSystemTime(minutesLater(day + 1));
    vi.spyOn(files, "remove").mockRejectedValueOnce(new Error("the storage does not answer"));

    await runNightly().expect(500);
    expect((await everything()).visits).toEqual([]);
    expect((await everything()).photos).toHaveLength(2);
    expect((await runNightly().expect(200)).body).toEqual({ ran: true });
    expect((await everything()).photos).toEqual([]);
  });

  it("can only be started by the schedule", async () => {
    for (const wrong of ["", "Bearer ", "Bearer undefined", `Bearer ${cronSecret}x`, cronSecret]) await runNightly(wrong).expect(403);
    await app.close();
    db = createPgliteKysely();
    app = await startApp({ settings: { cronSecret: undefined } });
    for (const guess of ["", "Bearer ", "Bearer undefined"]) await runNightly(guess).expect(403);
  });

  it("is in the schedule of the live site, once a day", () => {
    const { crons } = JSON.parse(readFileSync(join(import.meta.dirname, "../../../vercel.json"), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    expect(crons.filter(({ path }) => path === "/api/tasks/nightly")).toEqual([{ path: "/api/tasks/nightly", schedule: "0 18 * * *" }]);
  });
});
