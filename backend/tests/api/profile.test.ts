import type { Server } from "node:http";
import { Logger, type INestApplication } from "@nestjs/common";
import { exportSchema, maxPhotoSize, profileSchema, sessionSchema } from "@life-pulse/shared";
import type { Response } from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { openBrowser, openPhone, refusalOf, WhoController, type Device } from "../helpers/devices.ts";
import { aPhoto } from "../helpers/photos.ts";
import { startApp } from "../helpers/start-app.ts";

const password = "right password 1";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let emails: MemoryEmailSender;
let files: MemoryFileStorage;
beforeEach(async () => {
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  [emails, files] = [new MemoryEmailSender(), new MemoryFileStorage()];
  app = await startApp({ controllers: [WhoController], database, auth, emails, files });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await app.close();
});

async function signIn<App extends Device>(name: string, device: App): Promise<App>;
async function signIn(name: string): Promise<ReturnType<typeof openBrowser>>;
async function signIn(name: string, device: Device = openBrowser(app)) {
  const email = `${name}@example.com`;
  if (!(await auth.findLogin(email))) auth.addLogin(email, password, true);
  await device.send("post", "/auth/sign-in", { email, password });
  return device;
}
const profileOf = ({ body }: Response) => profileSchema.parse(body);
const show = async (device: Device) => profileOf(await device.send("get", "/me"));
const backgroundIsDone = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();
const photoKeys = () => [...(files as unknown as { files: Map<string, unknown> }).files.keys()];

describe("the profile", () => {
  it("starts with Dhaka, taka and the theme of the device", async () => {
    expect(await show(await signIn("tisha"))).toMatchObject({
      name: "tisha",
      email: "tisha@example.com",
      timeZone: "Asia/Dhaka",
      currency: "BDT",
      theme: "system",
      photoUrl: null,
      demo: null,
    });
  });

  it("comes with the first question of both apps, which is no error for somebody new", async () => {
    const browser = openBrowser(app);
    const ask = async () => sessionSchema.parse((await browser.send("get", "/session")).body).profile;
    expect(await ask()).toBeNull();
    await signIn("tisha", browser);
    expect(await ask()).toEqual(await show(browser));
    await browser.send("post", "/auth/sign-out");
    expect(await ask()).toBeNull();
  });

  it("can be changed in parts, and other devices see it", async () => {
    const [browser, phone] = [await signIn("tisha"), await signIn("tisha", openPhone(app))];
    const change = { name: "  Tisha Karim ", theme: "dark" };
    expect(profileOf(await browser.send("patch", "/me", change))).toMatchObject({ name: "Tisha Karim", theme: "dark" });
    await phone.send("patch", "/me", { timeZone: "Europe/Dublin", currency: "EUR" });
    expect(await show(browser)).toMatchObject({ name: "Tisha Karim", theme: "dark", timeZone: "Europe/Dublin", currency: "EUR" });
  });

  it("is answered with what other requests have changed in the same moment", async () => {
    const browser = await signIn("tisha");
    const { users } = database.repositories;
    const update = users.update.bind(users);
    // The request has read the person already, and before it writes, two others are done.
    vi.spyOn(users, "update").mockImplementationOnce(async (id, change) => {
      await update(id, { theme: "dark" });
      await update(id, { currency: "EUR" });
      return update(id, change);
    });
    const expected = { theme: "dark", currency: "EUR", timeZone: "Europe/Dublin" };
    expect(profileOf(await browser.send("patch", "/me", { timeZone: "Europe/Dublin" }))).toMatchObject(expected);

    const themes = ["light", "dark", "system", "light"] as const;
    const answers = await Promise.all(themes.map((theme) => browser.send("patch", "/me", { theme })));
    expect(answers.map((answer) => profileOf(answer).theme)).toEqual(themes);
  });

  it("keeps a new theme when a photo is changed or removed in the same moment", async () => {
    const browser = await signIn("tisha");
    const { id } = await show(browser);
    const { users, files: rows } = database.repositories;
    const totalSize = rows.totalSize.bind(rows);
    vi.spyOn(rows, "totalSize").mockImplementationOnce(async () => {
      await users.update(id, { theme: "dark" });
      return totalSize();
    });
    expect(profileOf(await browser.upload("/me/photo", await aPhoto()))).toMatchObject({ theme: "dark", photoUrl: expect.any(String) as string });

    const release = rows.release.bind(rows);
    vi.spyOn(rows, "release").mockImplementationOnce(async (...args) => {
      await users.update(id, { theme: "light" });
      return release(...args);
    });
    expect(profileOf(await browser.send("delete", "/me/photo"))).toMatchObject({ theme: "light", photoUrl: null });
  });

  it("refuses what is not in the lists", async () => {
    const browser = await signIn("tisha");
    const wrong = { name: "", theme: "pink", currency: "XYZ", timeZone: "Moon/Base" };
    const { code, fields } = refusalOf(await browser.send("patch", "/me", wrong));
    expect([code, Object.keys(fields).sort()]).toEqual(["invalid_input", ["currency", "name", "theme", "timeZone"]]);
  });
});

describe("the profile photo", () => {
  it.each([
    ["web", () => openBrowser(app)],
    ["phone", () => openPhone(app)],
  ])("is changed and removed in the %s app, and nothing of an old one stays", async (_name, open) => {
    const device = await signIn("tisha", open());
    const first = profileOf(await device.upload("/me/photo", await aPhoto()));
    expect(first.photoUrl).toMatch(/^data:image\/webp;base64,/);
    const [firstKey] = photoKeys();

    await device.upload("/me/photo", await aPhoto("png"));
    await backgroundIsDone();
    expect(photoKeys()).toHaveLength(1);
    expect(photoKeys()).not.toContain(firstKey);

    expect(profileOf(await device.send("delete", "/me/photo")).photoUrl).toBeNull();
    expect((await show(device)).photoUrl).toBeNull();
    await backgroundIsDone();
    expect(photoKeys()).toEqual([]);
  });

  it("is refused when it is no photo, too big or missing", async () => {
    const browser = await signIn("tisha");
    expect(refusalOf(await browser.upload("/me/photo", new TextEncoder().encode("hello"))).fields).toHaveProperty("photo");
    expect(refusalOf(await browser.upload("/me/photo", new Uint8Array(maxPhotoSize + 1))).code).toBe("too_large");
    expect(refusalOf(await browser.send("put", "/me/photo")).fields).toEqual({ photo: "Please choose a photo." });
    expect(photoKeys()).toEqual([]);
  });

  it("has a limit for each day", async () => {
    const browser = await signIn("tisha");
    const photo = await aPhoto("jpeg", 60, 60);
    for (let count = 0; count < 30; count++) expect((await browser.upload("/me/photo", photo)).status).toBe(200);
    expect(refusalOf(await browser.upload("/me/photo", photo)).message).toMatch(/^You have added many photos today/);
  });

  it("is refused when the free storage is full", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    vi.spyOn(database.repositories.files, "totalSize").mockResolvedValue(300 * 1024 * 1024);
    const browser = await signIn("tisha");
    expect(refusalOf(await browser.upload("/me/photo", await aPhoto())).message).toMatch(/free storage for photos is full/);
  });

  it("does not take the whole profile with it when the storage does not answer", async () => {
    const log = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const browser = await signIn("tisha");
    await browser.upload("/me/photo", await aPhoto());
    vi.spyOn(files, "temporaryLink").mockRejectedValue(new Error("no answer"));
    expect(await show(browser)).toMatchObject({ name: "tisha", photoUrl: null });
    expect(log).toHaveBeenCalled();
  });

  it("that stops in the middle leaves nothing behind", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const browser = await signIn("tisha");
    vi.spyOn(database, "transaction").mockRejectedValueOnce(new Error("the connection was lost"));
    expect((await browser.upload("/me/photo", await aPhoto())).status).toBe(500);
    expect((await show(browser)).photoUrl).toBeNull();
    const inTwoHours = new Date(Date.now() + 2 * 60 * 60_000);
    expect(await database.repositories.files.listToRemove(inTwoHours, 10)).toEqual(photoKeys());
  });
});

describe("the password", () => {
  const change = { currentPassword: password, newPassword: "new password 2" };

  it("is changed for all my apps, and other devices are logged out", async () => {
    const [browser, phone] = [await signIn("tisha"), await signIn("tisha", openPhone(app))];
    expect((await browser.send("put", "/me/password", change)).body).toEqual({ done: true });
    expect(await auth.checkPassword("tisha@example.com", "new password 2")).not.toBeNull();
    expect([await browser.who(), await phone.who()]).toEqual(["tisha", null]);
    await backgroundIsDone();
    expect(emails.sent.at(-1)).toMatchObject({ to: "tisha@example.com", subject: "Your password was changed" });
  });

  it.each([
    [{ ...change, currentPassword: "wrong password 1" }, { currentPassword: "This is not your password." }],
    [{ ...change, newPassword: password }, { newPassword: "This is your password already." }],
    [{ ...change, newPassword: "short1" }, { newPassword: "Please use at least 10 characters." }],
  ])("stays with %j", async (input, fields) => {
    const browser = await signIn("tisha");
    expect(refusalOf(await browser.send("put", "/me/password", input)).fields).toEqual(fields);
    expect(await auth.checkPassword("tisha@example.com", password)).not.toBeNull();
  });

  it("cannot be guessed by somebody with the open phone of another person", async () => {
    const phone = await signIn("tisha", openPhone(app));
    const guess = () => phone.send("put", "/me/password", { ...change, currentPassword: "wrong password 1" });
    for (let round = 0; round < 10; round++) expect((await guess()).status).toBe(400);
    expect((await guess()).status).toBe(429);
  });
});

describe("the data of a person", () => {
  it("can be taken along, with the photo", async () => {
    const browser = await signIn("tisha");
    await browser.upload("/me/photo", await aPhoto());
    const { profile, photo } = exportSchema.parse((await browser.send("get", "/me/export")).body);
    expect(profile).toMatchObject({ name: "tisha", email: "tisha@example.com", currency: "BDT" });
    expect(photo?.type).toBe("image/webp");
    expect(Buffer.from(photo!.base64, "base64").subarray(8, 12).toString()).toBe("WEBP");
  });

  it("is all gone after deleting the account, and only the login stays", async () => {
    const [browser, phone] = [await signIn("tisha"), await signIn("tisha", openPhone(app))];
    await browser.upload("/me/photo", await aPhoto());
    expect(refusalOf(await browser.send("post", "/me/delete", { password: "wrong password 1" })).fields).toHaveProperty("password");
    expect(await browser.who()).toBe("tisha");

    const { id } = await show(browser);
    expect((await browser.send("post", "/me/delete", { password })).body).toEqual({ done: true });
    expect(browser.cookies.has("session")).toBe(false);
    expect([await browser.who(), await phone.who()]).toEqual([null, null]);
    expect(await database.repositories.users.find(id)).toBeNull();
    await backgroundIsDone();
    expect(photoKeys()).toEqual([]);
    expect(emails.sent.at(-1)).toMatchObject({ subject: "Your Life Pulse account was deleted" });

    // The login still works, for the other apps. Here it starts with a new and empty profile.
    const again = await openBrowser(app).send("post", "/auth/sign-in", { email: "tisha@example.com", password });
    expect(again.body).toMatchObject({ isNew: true });
  });
});

describe("somebody else", () => {
  it("is never read or changed, whatever id a request has", async () => {
    const [tisha, rafi] = [await signIn("tisha"), await signIn("rafi", openPhone(app))];
    await rafi.upload("/me/photo", await aPhoto());
    const before = await show(rafi);
    const row = await database.repositories.users.find(before.id);

    const foreign = { id: before.id, userId: before.id, user_id: before.id, photoFileId: row!.photoFileId, authSubject: row!.authSubject, kind: "demo", email: before.email };
    expect(profileOf(await tisha.send("patch", "/me", { ...foreign, name: "Changed" }))).toMatchObject({
      name: "Changed",
      email: "tisha@example.com",
      photoUrl: null,
      demo: null,
    });
    for (const path of [`/me?id=${before.id}`, `/me/${before.id}`, `/users/${before.id}`, `/files/${row!.photoFileId}`]) {
      const { status, text } = await tisha.send("get", path);
      expect([path, status === 200 && text.includes("rafi")]).toEqual([path, false]);
    }
    await tisha.send("delete", `/me/photo?id=${row!.photoFileId}`);
    await tisha.send("post", "/me/delete", { ...foreign, password });
    await backgroundIsDone();

    expect(await show(rafi)).toEqual(before);
    expect(await database.repositories.users.find(before.id)).toEqual(row);
  });

  it("without a session gets nothing", async () => {
    const stranger = openBrowser(app);
    for (const [method, path] of [["get", "/me"], ["patch", "/me"], ["put", "/me/photo"], ["delete", "/me/photo"], ["put", "/me/password"], ["get", "/me/export"], ["post", "/me/delete"], ["post", "/auth/sign-out"], ["post", "/auth/sign-out-everywhere"]] as const) {
      expect([path, refusalOf(await stranger.send(method, path)).code]).toEqual([path, "not_signed_in"]);
    }
  });
});
