import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { emailPreviewsSchema, errorSchema, profileSchema, signedInSchema } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { openBrowser, openPhone, refusalOf, WhoController, type Device } from "../helpers/devices.ts";
import { aVisit, minutesLater, noon } from "../helpers/people.ts";
import { aPhoto } from "../helpers/photos.ts";
import { startApp } from "../helpers/start-app.ts";

const day = 24 * 60;

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let files: MemoryFileStorage;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  [database, auth, files] = [createMemoryDatabase(), new MemoryAuthProvider(), new MemoryFileStorage()];
  app = await startApp({ controllers: [WhoController], database, auth, files });
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const tryDemo = (device: Device, timeZone?: string) => device.send("post", "/demo", { timeZone });
const openVisits = async () => (await database.repositories.visits.countOpen(new Date())).count;
const show = async (device: Device) => profileSchema.parse((await device.send("get", "/me")).body);
const backgroundIsDone = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();

describe.each([
  ["web", (network?: string) => openBrowser(app, network)],
  ["phone", (network?: string) => openPhone(app, network)],
])("the demo in the %s app", (_name, open) => {
  it("opens with one tap for a day, in the time zone of the visitor", async () => {
    const device = open();
    const answer = signedInSchema.parse((await tryDemo(device, "Europe/Dublin")).body);
    expect(answer).toMatchObject({ next: "signed_in", isNew: false, deviceToken: null });
    expect(await show(device)).toMatchObject({
      name: "Nadia",
      email: "nadia@example.com",
      timeZone: "Europe/Dublin",
      demo: { endsAt: minutesLater(day).toISOString() },
    });

    vi.setSystemTime(minutesLater(day - 1));
    expect(await device.who()).toBe("Nadia");
    vi.setSystemTime(minutesLater(day));
    expect(await device.who()).toBeNull();
  });

  it("is the same one when the visitor taps again, and a new one after leaving", async () => {
    const device = open();
    await tryDemo(device);
    const { id } = await show(device);
    await tryDemo(device);
    expect((await show(device)).id).toBe(id);
    expect(await openVisits()).toBe(1);

    await device.send("post", "/auth/sign-out");
    expect([await device.who(), await openVisits()]).toEqual([null, 0]);
    expect(await database.repositories.users.find(id)).toBeNull();
    await tryDemo(device);
    expect((await show(device)).id).not.toBe(id);
  });

  it("is a private copy, so two visitors never see each other", async () => {
    const [first, second] = [open(), open()];
    await tryDemo(first);
    await tryDemo(second);
    await first.send("patch", "/me", { name: "Changed", theme: "dark" });
    await first.upload("/me/photo", await aPhoto());
    expect(await show(second)).toMatchObject({ name: "Nadia", theme: "system", photoUrl: null });

    await second.send("post", "/auth/sign-out");
    expect(await show(first)).toMatchObject({ name: "Changed", photoUrl: expect.stringContaining("data:") as string });
  });

  it("ends when the visitor logs in with an account, and its photo is gone at once", async () => {
    auth.addLogin("tisha@example.com", "right password 1", true);
    const device = open();
    await tryDemo(device);
    await device.upload("/me/photo", await aPhoto());
    await device.send("post", "/auth/sign-in", { email: "tisha@example.com", password: "right password 1" });
    expect([await device.who(), await openVisits()]).toEqual(["tisha", 0]);
    await backgroundIsDone();
    expect((files as unknown as { files: Map<string, unknown> }).files.size).toBe(0);

    // The other way round, nobody loses the account by accident.
    expect(refusalOf(await tryDemo(device)).message).toBe("You are logged in. Log out first, and then try the demo.");
    expect(await device.who()).toBe("tisha");
  });

  it("says why a visitor has no password and no account", async () => {
    const device = open();
    await tryDemo(device);
    for (const [method, path] of [["put", "/me/password"], ["post", "/me/delete"], ["post", "/auth/sign-out-everywhere"]] as const) {
      expect([path, refusalOf(await device.send(method, path)).code]).toEqual([path, "demo_limited"]);
    }
    const { emails } = emailPreviewsSchema.parse((await device.send("get", "/demo/emails")).body);
    expect(emails.map(({ code }) => code)).toEqual(["123456", "123456", "123456", null, null]);
  });
});

describe("the limits of the demo", () => {
  it("are 100 visits a day for one network, and other networks go on", async () => {
    // Only Vercel says from which network a request comes.
    await app.close();
    app = await startApp({ settings: { isOnVercel: true } });
    for (let count = 0; count < 100; count++) expect((await tryDemo(openBrowser(app, "203.0.113.1"))).status).toBe(200);
    expect(refusalOf(await tryDemo(openBrowser(app, "203.0.113.1"))).message).toMatch(
      /^The demo was opened many times from your network today. Please try again in \d+ hours\.$/,
    );
    expect((await tryDemo(openBrowser(app, "203.0.113.2"))).status).toBe(200);
  });

  it("are 300 open visits, and the page says when the next place is free", async () => {
    const { visits } = database.repositories;
    for (let count = 0; count < 299; count++) await visits.create(aVisit(minutesLater(60 + count)));
    const last = openBrowser(app);
    await tryDemo(last);

    const refused = await tryDemo(openPhone(app), "Asia/Dhaka");
    // 1 pm in London is 7 pm in Dhaka.
    expect(refused.status).toBe(429);
    expect(refused.headers["retry-after"]).toBe("3600");
    expect(errorSchema.parse(refused.body).error).toMatchObject({
      code: "demo_full",
      message: "The demo is full right now. The next place is free at 7:00 pm at the latest. You can also make an account.",
    });

    await last.send("post", "/auth/sign-out");
    expect((await tryDemo(openPhone(app))).status).toBe(200);
  });

  it("make room by removing ended visits", async () => {
    const ended = Array.from({ length: 7 }, () => aVisit(minutesLater(-1)));
    for (const visit of ended) await database.repositories.visits.create(visit);
    await tryDemo(openBrowser(app));
    await backgroundIsDone();
    const left = await Promise.all(ended.map(({ id }) => database.repositories.visits.find(id)));
    expect(left.filter(Boolean)).toHaveLength(2);
  });

  it("are 10 photos for one visit", async () => {
    const browser = openBrowser(app);
    await tryDemo(browser);
    const photo = await aPhoto("jpeg", 60, 60);
    for (let count = 0; count < 10; count++) expect((await browser.upload("/me/photo", photo)).status).toBe(200);
    expect(refusalOf(await browser.upload("/me/photo", photo)).message).toMatch(/^A demo visit has room for 10 photos\./);
  });

  it("are 100 photos a day for one network", async () => {
    await app.close();
    app = await startApp({ settings: { isOnVercel: true }, files });
    const photo = await aPhoto("jpeg", 20, 20);
    const visitors = Array.from({ length: 11 }, () => openBrowser(app, "203.0.113.1"));
    for (const visitor of visitors) await tryDemo(visitor);
    const last = visitors.pop()!;
    for (const visitor of visitors) {
      for (let count = 0; count < 10; count++) expect((await visitor.upload("/me/photo", photo)).status).toBe(200);
    }
    expect(refusalOf(await last.upload("/me/photo", photo)).message).toMatch(/^Your network has added many demo photos today\./);
  });

  it("refuse a time zone that does not exist", async () => {
    expect(refusalOf(await tryDemo(openBrowser(app), "Moon/Base")).fields).toHaveProperty("timeZone");
  });
});
