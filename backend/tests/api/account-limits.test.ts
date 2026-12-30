import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, WhoController, type Device } from "../helpers/devices.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { startApp } from "../helpers/start-app.ts";

const email = "tisha@example.com";
const password = "right password 1";

let app: INestApplication<Server>;
let database: Database;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  database = createMemoryDatabase();
  const auth = new MemoryAuthProvider();
  auth.addLogin(email, password, true);
  // Only on Vercel, the network comes from a header. So each device here can have its own.
  const settings = { isOnVercel: true, refusedSignInMilliseconds: 0 };
  app = await startApp({ controllers: [WhoController], database, auth, emails: new MemoryEmailSender(), settings });
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const signIn = async (device: Device, change: object = {}) =>
  (await device.send("post", "/auth/sign-in", { email, password, ...change })).status;
const guess = (device: Device, address = email) => signIn(device, { email: address, password: "wrong password 1" });
const askForCode = async (device: Device, address = email, path = "forgot") =>
  (await device.send("post", `/auth/${path}`, { email: address, name: "Tisha" })).status;
const times = async (count: number, act: (round: number) => Promise<number>) => {
  const answers: number[] = [];
  for (let round = 0; round < count; round++) answers.push(await act(round));
  return answers;
};
const network = (number: number) => `198.51.${Math.floor(number / 250)}.${(number % 250) + 1}`;

describe("somebody who guesses a password", () => {
  it("is stopped after 10 tries, and hears when to come back", async () => {
    const stranger = openBrowser(app);
    expect(new Set(await times(10, () => guess(stranger)))).toEqual(new Set([400]));
    expect(await signIn(stranger)).toBe(429);
    const refused = await stranger.send("post", "/auth/sign-in", { email, password });
    expect(refusalOf(refused)).toMatchObject({
      code: "too_many_requests",
      message: "Too many tries. Please try again in 15 minutes.",
    });
    vi.setSystemTime(minutesLater(15));
    expect(await signIn(stranger)).toBe(200);
  });

  it("is stopped for this email also from many networks", async () => {
    const answers = await times(60, (round) => guess(openBrowser(app, network(round))));
    expect(answers.filter((status) => status === 400)).toHaveLength(50);
  });

  it("is stopped when trying many emails from one network", async () => {
    const answers = await times(310, (round) => guess(openBrowser(app), `person-${round}@example.com`));
    expect(answers.filter((status) => status === 400)).toHaveLength(300);
  });

  it.each([
    ["web", () => openBrowser(app, network(700))],
    ["phone", () => openPhone(app, network(700))],
  ])("cannot lock the person out on a %s that they have used before", async (_name, open) => {
    const own = open();
    expect(await signIn(own)).toBe(200);
    await own.send("post", "/auth/sign-out");
    await times(60, (round) => guess(openBrowser(app, network(round))));
    // Also not from the same mobile network, where both have one address.
    await times(12, () => guess(openBrowser(app, network(700))));

    expect(await signIn(own)).toBe(200);
    expect(await askForCode(own)).toBe(200);
  });

  it("cannot lock the person out on a new device either, when the guesses come from one network", async () => {
    // Four times 15 minutes are one hour, the time of the limit for all new devices.
    for (const quarter of [0, 1, 2, 3]) {
      vi.setSystemTime(minutesLater(quarter * 15));
      await times(12, () => guess(openBrowser(app, network(1))));
    }
    expect(await signIn(openBrowser(app, network(2)))).toBe(200);
  });

  it("gets no more tries with an invented device, or with a device of another person", async () => {
    const stranger = openBrowser(app);
    await stranger.send("post", "/auth/sign-up", { email: "stranger@example.com", name: "Stranger" });
    const { KnownDevices } = await import("../../src/auth/known-devices.ts");
    const ofStranger = app.get(KnownDevices).createToken("stranger@example.com");
    for (const token of [ofStranger, `${crypto.randomUUID()}.${"0".repeat(64)}`, "x", "."]) {
      stranger.cookies.set("__Host-device", token);
      await times(3, () => guess(stranger));
    }
    expect(await signIn(stranger)).toBe(429);
  });
});

describe("codes", () => {
  it("go to one email at most 20 times a day, however many networks ask", async () => {
    const answers = await times(25, (round) => askForCode(openBrowser(app, network(round))));
    expect(answers.filter((status) => status === 200)).toHaveLength(20);
  });

  it("are not used up for somebody else by one stranger", async () => {
    await times(30, () => askForCode(openBrowser(app, network(1))));
    expect(await askForCode(openBrowser(app, network(2)))).toBe(200);
  });

  it("have a limit for one network, but a known device behind it still gets one", async () => {
    const own = openBrowser(app);
    await signIn(own);
    const answers = await times(55, (round) => askForCode(openBrowser(app), `person-${round}@example.com`));
    expect(answers.filter((status) => status === 200)).toHaveLength(50);
    expect(await askForCode(own)).toBe(200);
  });

  it("have the same limits for an email that nobody knows, so the limits tell nothing either", async () => {
    const answersFor = (address: string, start: number) =>
      times(25, (round) => askForCode(openBrowser(app, network(start + round)), address));
    expect(await answersFor("nobody@example.com", 0)).toEqual(await answersFor(email, 100));
  });

  it("for new accounts cannot use up the codes for forgotten passwords", async () => {
    const answers = await times(100, (round) =>
      askForCode(openBrowser(app, network(round)), `person-${round}@example.com`, "sign-up"),
    );
    expect(answers.filter((status) => status === 200)).toHaveLength(90);
    expect(await askForCode(openBrowser(app))).toBe(200);
  });

  it("stop for everybody before the free mail account is used up", async () => {
    await times(135, (round) => askForCode(openBrowser(app, network(round)), `person-${round}@example.com`));
    const refused = await openBrowser(app).send("post", "/auth/forgot", { email });
    expect(refusalOf(refused).message).toBe("Our free email service has reached its limit for today. Please try again in 12 hours.");
  });
});

it("no email, address or code is in the names of the counters", async () => {
  const hit = vi.spyOn(database.repositories.rateLimits, "hit");
  await guess(openBrowser(app));
  await askForCode(openBrowser(app));
  expect(hit).toHaveBeenCalled();
  for (const [{ bucket }] of hit.mock.calls) expect(bucket).toMatch(/^[a-z:-]+:[0-9a-f]{64}$/);
});
