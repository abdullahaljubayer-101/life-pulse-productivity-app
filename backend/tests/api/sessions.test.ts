import type { Server } from "node:http";
import { Controller, Get, Post, type INestApplication } from "@nestjs/common";
import { errorSchema } from "@life-pulse/shared";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { Current, OnlyRealAccounts, Public } from "../../src/sessions/session.guard.ts";
import { SessionsService, type CurrentSession } from "../../src/sessions/sessions.service.ts";
import { aPerson, aVisit, aVisitor, minutesLater, noon } from "../helpers/people.ts";
import { startApp } from "../helpers/start-app.ts";

@Controller("test")
class TestController {
  @Get("who")
  who(@Current() { user }: CurrentSession) {
    return { name: user.name };
  }

  @Get("open")
  @Public()
  open() {
    return {};
  }

  @Post("change")
  change(@Current() { user }: CurrentSession) {
    return { name: user.name };
  }

  @Post("password")
  @OnlyRealAccounts("Demo accounts have no password.")
  password() {
    return {};
  }
}

const phone = { "X-App-Version": "0.1.0" };
const ownSite = { "X-Life-Pulse": "1" };

describe("sessions and guards", () => {
  let app: INestApplication<Server>;
  let database: Database;
  let tisha: User;
  let nadia: User;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: noon });
    database = createMemoryDatabase();
    app = await startApp({ controllers: [TestController], database });
    const visit = aVisit(minutesLater(60));
    [tisha, nadia] = [aPerson(), aVisitor(visit)];
    await database.repositories.visits.create(visit);
    await database.repositories.users.create(tisha);
    await database.repositories.users.create(nadia);
  });
  afterEach(async () => {
    vi.useRealTimers();
    await app.close();
  });

  const open = async (user: User, client: "web" | "phone" = "web", endsAt?: Date) =>
    (await app.get(SessionsService).open(user, client, endsAt)).token;
  const get = (path: string, headers: Record<string, string> = {}) =>
    request(app.getHttpServer()).get(`/api/test/${path}`).set(headers);
  const post = (path: string, headers: Record<string, string>) =>
    request(app.getHttpServer()).post(`/api/test/${path}`).set(headers);
  const codeOf = (answer: { body: unknown }) => errorSchema.parse(answer.body).error.code;

  it("close every route that is not marked as public", async () => {
    expect(codeOf(await get("who").expect(401))).toBe("not_signed_in");
    await get("open").expect(200);
    await get("who", { Cookie: `session=${await open(tisha)}` }).expect(200, { name: "Tisha" });
  });

  it("keep the two ways apart, so a stolen token does not open the other door", async () => {
    const [web, onPhone] = [await open(tisha), await open(tisha, "phone")];
    await get("who", { ...phone, Authorization: `Bearer ${onPhone}` }).expect(200);
    await get("who", { ...phone, Authorization: `Bearer ${web}` }).expect(401);
    await get("who", { ...phone, Cookie: `session=${web}` }).expect(401);
    await get("who", { Authorization: `Bearer ${onPhone}` }).expect(401);
    await get("who", { Cookie: `session=${onPhone}` }).expect(401);
    await get("who", { ...phone, Authorization: "Bearer nothing-that-we-know-0123456789" }).expect(401);
  });

  it("end after 30 quiet days, and last longer when they are used", async () => {
    const cookie = { Cookie: `session=${await open(tisha)}` };
    const day = 24 * 60;
    vi.setSystemTime(minutesLater(10));
    expect((await get("who", cookie).expect(200)).headers["set-cookie"]).toBeUndefined();

    vi.setSystemTime(minutesLater(29 * day));
    const [renewed] = (await get("who", cookie).expect(200)).headers["set-cookie"] as unknown as string[];
    expect(renewed).toContain(cookie.Cookie);
    expect(renewed).toContain(`Expires=${minutesLater(59 * day).toUTCString()}`);

    vi.setSystemTime(minutesLater(58 * day));
    await get("who", cookie).expect(200);
    vi.setSystemTime(minutesLater(89 * day));
    await get("who", cookie).expect(401);
  });

  it("of a demo visit end at a fixed time, however long somebody stays", async () => {
    const cookie = { Cookie: `session=${await open(nadia, "web", minutesLater(3 * 24 * 60))}` };
    vi.setSystemTime(minutesLater(2 * 24 * 60));
    expect((await get("who", cookie).expect(200)).headers["set-cookie"]).toBeUndefined();
    vi.setSystemTime(minutesLater(3 * 24 * 60));
    await get("who", cookie).expect(401);
  });

  it("let only real accounts do what a demo visitor cannot, and say why", async () => {
    await post("password", { ...ownSite, Cookie: `session=${await open(tisha)}` }).expect(201);
    const refused = await post("password", { ...ownSite, Cookie: `session=${await open(nadia)}` }).expect(403);
    expect(errorSchema.parse(refused.body).error).toMatchObject({
      code: "demo_limited",
      message: "Demo accounts have no password.",
    });
  });

  it("are 20 at most for one person", async () => {
    const first = await open(tisha);
    vi.setSystemTime(minutesLater(1));
    for (let count = 0; count < 20; count++) await open(tisha);
    await get("who", { Cookie: `session=${first}` }).expect(401);
  });

  it("cannot be used by another site", async () => {
    const cookie = { Cookie: `session=${await open(tisha)}` };
    const refused = async (headers: Record<string, string>) =>
      expect(codeOf(await post("change", { ...cookie, ...headers }).expect(403))).toBe("not_allowed");
    // A form cannot send the header at all.
    await refused({});
    await refused({ ...ownSite, "Sec-Fetch-Site": "cross-site" });
    await refused({ ...ownSite, "Sec-Fetch-Site": "same-site" });
    await refused({ ...ownSite, Origin: "https://other.example.com" });
    await refused({ ...ownSite, Origin: "null" });

    await post("change", { ...cookie, ...ownSite }).expect(201);
    await post("change", { ...cookie, ...ownSite, "Sec-Fetch-Site": "same-origin" }).expect(201);
    await post("change", { ...cookie, ...ownSite, Host: "life.example.com", Origin: "https://life.example.com" }).expect(201);
  });

  it("have a cookie on the live site that only https and only this address can use", async () => {
    await app.close();
    app = await startApp({ controllers: [TestController], database, settings: { isOnVercel: true } });
    const token = await open(tisha);
    await get("who", { Cookie: `session=${token}` }).expect(401);
    vi.setSystemTime(minutesLater(3 * 24 * 60));
    const [cookie] = (await get("who", { Cookie: `__Host-session=${token}` }).expect(200)).headers["set-cookie"] as unknown as string[];
    expect(cookie).toMatch(/^__Host-session=.*; Path=\/; .*; HttpOnly; Secure; SameSite=Lax$/);
  });
});
