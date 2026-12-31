import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { newId } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { refusalOf, type Device } from "../helpers/devices.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

/** Sunday, 31 January 2027, 6 pm in Dhaka. */
const now = new Date("2027-01-31T12:00:00Z");

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let tisha: Device;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  tisha = await signedIn(app, auth, "tisha");
  await tisha.send("delete", "/me/sample-data");
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

type Saved = Record<string, unknown> & { id: string };
const lunch = { kind: "spending", amount: 18_050, currency: "BDT", day: "2027-01-31", note: "Lunch" };
/** What each form sends, what the person changes before the second try, and where all of them are. */
const forms = [
  { path: "/todos", input: { title: "Pack", steps: [{ title: "Books" }] }, change: { title: "Pack all" }, list: "/todos", name: "todos" },
  { path: "/money/entries", input: lunch, change: { amount: 20_000 }, list: "/money/months/2027-01", name: "entries" },
  { path: "/habits", input: { name: "Water", goal: 8, unit: "glasses" }, change: { goal: 6 }, list: "/habits", name: "habits" },
  { path: "/projects", input: { name: "Move" }, change: { name: "Move house" }, list: "/projects", name: "projects" },
  { path: "/categories", input: { name: "Garden", kind: "spending" }, change: { name: "Plants" }, list: "/categories", name: "money" },
];

describe.each(forms)("a form for $path that is sent again, because the answer got lost", ({ path, input, change, list, name }) => {
  const all = async (device = tisha) => ((await device.send("get", list)).body as Record<string, Saved[]>)[name]!;
  const send = (body: object, device = tisha) => device.send("post", path, body);

  it("saves one thing", async () => {
    const before = (await all()).length;
    const id = newId();
    const first = await send({ ...input, id });
    expect(first.body).toMatchObject({ id });
    const again = await send({ ...input, id });
    expect(again.status).toBe(first.status);
    expect(again.body).toMatchObject({ id });
    expect((await all()).filter((one) => one.id === id)).toHaveLength(1);
    expect(await all()).toHaveLength(before + 1);
  });

  it("saves what stands in the form now", async () => {
    const id = newId();
    await send({ ...input, id });
    const again = await send({ ...input, ...change, id });
    const key = "name" in change ? { name: change.name } : change;
    expect(again.body).toMatchObject({ id, ...key });
    expect((await all()).find((one) => one.id === id)).toMatchObject(key);
  });

  it("saves one thing when both tries come at the same moment", async () => {
    const before = (await all()).length;
    const id = newId();
    const answers = await Promise.all([send({ ...input, id }), send({ ...input, id }), send({ ...input, id })]);
    for (const { body } of answers) expect(body).toMatchObject({ id });
    expect(await all()).toHaveLength(before + 1);
  });

  it("counts as one new thing of the day", async () => {
    const takesRoom = vi.spyOn(database.repositories.rateLimits, "hit");
    const newThings = () => new Set(takesRoom.mock.calls.map(([{ bucket }]) => bucket.split(":")[0]!));
    const id = newId();
    await send({ ...input, id });
    const [forNew] = newThings();
    takesRoom.mockClear();
    await send({ ...input, id });
    expect(newThings().size).toBeGreaterThan(0);
    expect(newThings()).not.toContain(forNew);
  });

  it("still adds a new one each time for a phone app from before, which sends no id", async () => {
    const before = (await all()).length;
    await send(input);
    // Two categories cannot have one name.
    await send(path === "/categories" ? { ...input, name: "Balcony" } : input);
    expect(await all()).toHaveLength(before + 2);
  });

  it("cannot change or show something of another person, and does not tell that it is there", async () => {
    const id = newId();
    await send({ ...input, id });
    const saved = (await all()).find((one) => one.id === id);
    const rafi = await signedIn(app, auth, "rafi");
    const before = await all(rafi);
    const answer = await send({ ...input, ...change, id }, rafi);
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(refusalOf(answer).message).not.toMatch(/another|somebody|person/i);
    expect(JSON.stringify(answer.body)).not.toContain(id);
    expect(await all(rafi)).toEqual(before);
    expect((await all()).find((one) => one.id === id)).toEqual(saved);
  });

  it("needs a real id", async () => {
    expect(refusalOf(await send({ ...input, id: "1" })).code).toBe("invalid_input");
  });
});
