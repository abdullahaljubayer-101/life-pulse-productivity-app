import type { Server } from "node:http";
import { Logger, type INestApplication } from "@nestjs/common";
import { codeSentSchema, signUpConfirmedSchema } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import type { Database } from "../../src/ports/database.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { codeFor, openBrowser, openPhone, refusalOf, WhoController, type Device } from "../helpers/devices.ts";
import { startApp } from "../helpers/start-app.ts";

const email = "tisha@example.com";
const password = "right password 1";
const wrongCode = "This code is wrong, too old or used already. Please check it, or ask for a new one.";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let emails: MemoryEmailSender;
beforeEach(async () => {
  [database, auth, emails] = [createMemoryDatabase(), new MemoryAuthProvider(), new MemoryEmailSender()];
  app = await startApp({ controllers: [WhoController], database, auth, emails });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

const allEmailsSent = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();
const askForCode = async (device: Device, path: "sign-up" | "forgot", address = email) => {
  const answer = await device.send("post", `/auth/${path}`, { email: address, name: "Tisha" });
  expect(answer.status).toBe(200);
  return codeSentSchema.parse(answer.body).codeId;
};
const signUp = async (device: Device) => {
  const codeId = await askForCode(device, "sign-up");
  return device.send("post", "/auth/sign-up/confirm", { codeId, code: await codeFor(app, emails, email), password });
};
const signIn = (device: Device, change: object = {}) => device.send("post", "/auth/sign-in", { email, password, ...change });

describe.each([
  ["in the web app", () => openBrowser(app)],
  ["in the phone app", () => openPhone(app)],
])("an account %s", (_name, open) => {
  it("starts with a code, then a password, and then the person is in", async () => {
    const device = open();
    const codeId = await askForCode(device, "sign-up");
    const code = await codeFor(app, emails, email);
    expect(await auth.findLogin(email)).toBeNull();

    const first = await device.send("post", "/auth/sign-up/confirm", { codeId, code: ` ${code.slice(0, 3)} ${code.slice(3)}` });
    expect(first.body).toEqual({ next: "choose_password" });
    expect(await auth.findLogin(email)).toBeNull();
    expect(await device.who()).toBeNull();

    const second = await device.send("post", "/auth/sign-up/confirm", { codeId, code, password });
    expect(signUpConfirmedSchema.parse(second.body)).toMatchObject({ next: "signed_in", isNew: true });
    expect(await device.who()).toBe("Tisha");
  });

  it("opens with email and password, and closes again", async () => {
    await signUp(open());
    const device = open();
    expect((await signIn(device, { email: " Tisha@Example.com " })).body).toMatchObject({ next: "signed_in", isNew: false });
    expect(await device.who()).toBe("Tisha");
    expect((await device.send("post", "/auth/sign-out")).status).toBe(200);
    expect(await device.who()).toBeNull();
  });

  it("gets a new password with a code, and all other devices are logged out", async () => {
    const [device, other] = [open(), open()];
    await signUp(other);
    const codeId = await askForCode(device, "forgot");
    const reset = await device.send("post", "/auth/reset", {
      codeId,
      code: await codeFor(app, emails, email),
      password: "new password 2",
    });
    expect(reset.body).toMatchObject({ next: "signed_in", isNew: false });
    expect(await device.who()).toBe("Tisha");
    expect(await other.who()).toBeNull();
    expect((await signIn(open())).status).toBe(400);
    expect((await signIn(open(), { password: "new password 2" })).status).toBe(200);

    await allEmailsSent();
    expect(emails.sent.at(-1)).toMatchObject({ to: email, subject: "Your password was changed" });
  });

  it("can be closed on all devices at once", async () => {
    const devices = [open(), openBrowser(app), openPhone(app)] as const;
    await signUp(devices[0]);
    for (const device of devices.slice(1)) await signIn(device);
    await devices[0].send("post", "/auth/sign-out-everywhere");
    expect(await Promise.all(devices.map((device) => device.who()))).toEqual([null, null, null]);
  });
});

describe("tokens", () => {
  it("are never in an answer for the web app, and the phone app gets no cookie", async () => {
    const browser = openBrowser(app);
    expect((await signUp(browser)).body).toMatchObject({ token: null, deviceToken: null });
    expect([...browser.cookies.keys()].sort()).toEqual(["device", "session"]);

    const answer = await signIn(openPhone(app));
    expect(answer.body).toMatchObject({ token: expect.any(String) as string, deviceToken: expect.any(String) as string });
    expect(answer.headers["set-cookie"]).toBeUndefined();
  });

  it("of the session before stop working when somebody signs in again", async () => {
    const browser = openBrowser(app);
    await signUp(browser);
    const before = browser.cookies.get("session")!;
    await signIn(browser);
    const old = openBrowser(app);
    old.cookies.set("session", before);
    expect(await old.who()).toBeNull();
    expect(await browser.who()).toBe("Tisha");
  });
});

// The login list belongs to several apps of mine.
describe("somebody with a login from another app", () => {
  let subject: string;
  beforeEach(() => {
    ({ subject } = auth.addLogin(email, password, true));
  });

  it("gets the same answer on the page as a new person, and only the email tells more", async () => {
    const known = await openBrowser(app).send("post", "/auth/sign-up", { email, name: "Tisha" });
    const unknown = await openBrowser(app).send("post", "/auth/sign-up", { email: "new@example.com", name: "Tisha" });
    expect(known.status).toBe(unknown.status);
    expect(Object.keys(known.body as object)).toEqual(Object.keys(unknown.body as object));
    await allEmailsSent();
    expect(emails.sent.map(({ to, text }) => [to, text.includes("You have a login already")]).sort()).toEqual([
      ["new@example.com", false],
      [email, true],
    ]);
  });

  it("is in after the code of a sign-up, with a new profile here and the old password", async () => {
    const browser = openBrowser(app);
    const codeId = await askForCode(browser, "sign-up");
    const code = await codeFor(app, emails, email);
    // Whoever sends a password here may not change the one that exists.
    const answer = await browser.send("post", "/auth/sign-up/confirm", { codeId, code, password: "another password 9" });
    expect(answer.body).toMatchObject({ next: "signed_in", isNew: true });
    expect(await auth.checkPassword(email, "another password 9")).toBeNull();
    expect(await auth.checkPassword(email, password)).toMatchObject({ subject });
  });

  it("gets a profile at the first sign-in, and only one when two requests arrive together", async () => {
    const [first, second] = [openBrowser(app), openPhone(app)];
    const answers = await Promise.all([signIn(first), signIn(second)]);
    expect(answers.map(({ body }) => (body as { isNew: boolean }).isNew).sort()).toEqual([false, true]);
    expect(await first.who()).toBe("tisha");
    expect(await second.who()).toBe("tisha");
  });

  it("cannot be taken over with an email that was never confirmed", async () => {
    auth.addLogin("open@example.com", "from a stranger 1", false);
    expect((await signIn(openBrowser(app), { email: "open@example.com", password: "from a stranger 1" })).status).toBe(400);
  });
});

describe("a sign-in", () => {
  it("says the same for a wrong password and an unknown email", async () => {
    await signUp(openBrowser(app));
    const wrong = await signIn(openBrowser(app), { password: "wrong password 1" });
    const unknown = await signIn(openBrowser(app), { email: "nobody@example.com" });
    expect(refusalOf(wrong)).toEqual({ code: "wrong_credentials", message: "The email or the password is wrong.", fields: {} });
    expect(refusalOf(unknown)).toEqual(refusalOf(wrong));
  });

  it("takes the same time for both, so the time tells nothing either", async () => {
    await app.close();
    app = await startApp({ controllers: [WhoController], database, auth, emails, settings: { refusedSignInMilliseconds: 300 } });
    const start = performance.now();
    await signIn(openBrowser(app));
    expect(performance.now() - start).toBeGreaterThanOrEqual(295);
  });
});

describe("codes", () => {
  it("are sent to nobody when the email of a forgotten password is unknown, and the answer is the same", async () => {
    expect(await askForCode(openBrowser(app), "forgot", "nobody@example.com")).toMatch(/^[0-9a-f-]{36}$/);
    await allEmailsSent();
    expect(emails.sent).toEqual([]);
  });

  it("allow 5 tries, and then not even the right one works", async () => {
    const browser = openBrowser(app);
    const codeId = await askForCode(browser, "sign-up");
    const right = await codeFor(app, emails, email);
    const wrong = right === "000000" ? "000001" : "000000";
    const answer = (code: string) => browser.send("post", "/auth/sign-up/confirm", { codeId, code, password });
    for (let round = 0; round < 5; round++) {
      expect(refusalOf(await answer(wrong))).toEqual({ code: "wrong_code", message: wrongCode, fields: { code: wrongCode } });
    }
    expect(refusalOf(await answer(right)).code).toBe("wrong_code");
  });

  it("work for 10 minutes and once", async () => {
    const start = new Date();
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const browser = openBrowser(app);
    const codeId = await askForCode(browser, "sign-up");
    const answer = { codeId, code: await codeFor(app, emails, email), password };
    vi.setSystemTime(start.getTime() + 10 * 60_000);
    expect(refusalOf(await browser.send("post", "/auth/sign-up/confirm", answer)).code).toBe("wrong_code");

    vi.setSystemTime(start.getTime() + 9 * 60_000);
    expect((await browser.send("post", "/auth/sign-up/confirm", answer)).status).toBe(200);
    expect(refusalOf(await openBrowser(app).send("post", "/auth/sign-up/confirm", answer)).code).toBe("wrong_code");
  });

  it("of a sign-up change no password, and the other way round", async () => {
    await signUp(openBrowser(app));
    const codeId = await askForCode(openBrowser(app), "sign-up");
    const code = await codeFor(app, emails, email);
    const answer = await openBrowser(app).send("post", "/auth/reset", { codeId, code, password: "new password 2" });
    expect(refusalOf(answer).code).toBe("wrong_code");
  });

  it("still work when the login service refuses the password", async () => {
    const browser = openBrowser(app);
    const codeId = await askForCode(browser, "sign-up");
    const code = await codeFor(app, emails, email);
    const { PasswordRefused } = await import("../../src/ports/auth-provider.ts");
    vi.spyOn(auth, "createLogin").mockRejectedValueOnce(new PasswordRefused());
    const refused = refusalOf(await browser.send("post", "/auth/sign-up/confirm", { codeId, code, password }));
    expect(refused.fields).toEqual({ password: "This password is too easy to guess. Please choose another one." });
    expect((await browser.send("post", "/auth/sign-up/confirm", { codeId, code, password })).status).toBe(200);
  });

  it("are in the database only as a hash", async () => {
    const create = vi.spyOn(database.repositories.emailCodes, "create");
    await askForCode(openBrowser(app), "sign-up");
    const code = await codeFor(app, emails, email);
    expect(JSON.stringify(create.mock.calls)).not.toContain(code);
  });

  it("that could not be sent are in the log, without the address", async () => {
    const log = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    vi.spyOn(emails, "send").mockRejectedValue(new Error("The email was not sent (EAUTH, answer 535)"));
    await askForCode(openBrowser(app), "sign-up");
    await allEmailsSent();
    expect(JSON.stringify(log.mock.calls)).toContain("send a sign-up code");
    expect(JSON.stringify(log.mock.calls)).not.toContain("tisha");
  });
});

describe("wrong input", () => {
  it.each([
    ["/auth/sign-up", { email: "tisha", name: " " }, ["email", "name"]],
    ["/auth/sign-up", { email, name: "x".repeat(61) }, ["name"]],
    ["/auth/sign-in", { email, password: "" }, ["password"]],
    ["/auth/reset", { codeId: "1", code: "12345", password: "short" }, ["codeId", "code", "password"]],
    ["/auth/reset", { codeId: crypto.randomUUID(), code: "123456", password: "only letters" }, ["password"]],
    ["/auth/reset", { codeId: crypto.randomUUID(), code: "123456", password: "ঢ1a".repeat(20) }, ["password"]],
  ])("%s names what is wrong in %j", async (path, body, fields) => {
    const { code, fields: named } = refusalOf(await openBrowser(app).send("post", path, body));
    expect(code).toBe("invalid_input");
    expect(Object.keys(named)).toEqual(fields);
  });
});

it("on the live site without its settings, accounts say so, and send nobody to wait for a code", async () => {
  await app.close();
  const { notSetUp } = await import("../../src/adapters/not-set-up.ts");
  const missing = notSetUp<MemoryEmailSender>("emails", { check: true, send: true, sent: true });
  vi.spyOn(Logger.prototype, "error").mockReturnValue();
  app = await startApp({ database, auth, emails: missing });
  for (const path of ["sign-up", "forgot"]) {
    expect(refusalOf(await openBrowser(app).send("post", `/auth/${path}`, { email, name: "Tisha" }))).toMatchObject({
      code: "unavailable",
      message: "This part of Life Pulse is not set up yet: emails.",
    });
  }
});
