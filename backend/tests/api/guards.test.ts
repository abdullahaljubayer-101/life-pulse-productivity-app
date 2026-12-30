import type { Server } from "node:http";
import { Controller, Get, Logger, type INestApplication } from "@nestjs/common";
import { errorSchema } from "@life-pulse/shared";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { RateLimit } from "../../src/limits/rate-limit.guard.ts";
import { Public } from "../../src/sessions/session.guard.ts";
import { startApp } from "../helpers/start-app.ts";

@Controller("test")
@Public()
class TestController {
  @Get("two")
  @RateLimit({ name: "two", max: 2, seconds: 60 })
  two() {
    return {};
  }

  @Get("free")
  free() {
    return {};
  }
}

let app: INestApplication<Server>;
const start = async (options: Parameters<typeof startApp>[0]) => {
  app = await startApp({ controllers: [TestController], ...options });
};
const get = (path: string, headers: Record<string, string> = {}) => request(app.getHttpServer()).get(path).set(headers);
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

describe("rate limits", () => {
  it("refuse one hit too many, say when to come back, and then start again", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T12:00:20Z") });
    await start({});
    await get("/api/test/two").expect(200);
    await get("/api/test/two").expect(200);

    const refused = await get("/api/test/two").expect(429);
    expect(errorSchema.parse(refused.body).error.code).toBe("too_many_requests");
    expect(refused.headers["retry-after"]).toBe("40");
    expect(errorSchema.parse(refused.body).error.message).toBe("That was a bit fast. Please try again in 1 minute.");

    vi.setSystemTime(new Date("2027-01-10T12:01:00Z"));
    await get("/api/test/two").expect(200);
  });

  it("do not touch other routes", async () => {
    await start({});
    for (let round = 0; round < 5; round++) await get("/api/test/free").expect(200);
  });

  it("count each network on its own on Vercel, and one IPv6 network as one", async () => {
    await start({ settings: { isOnVercel: true } });
    const from = (address: string) => get("/api/test/two", { "x-real-ip": address });
    await from("2001:db8:1:2::1").expect(200);
    await from("2001:db8:1:2:9:9:9:9").expect(200);
    await from("2001:db8:1:2::3").expect(429);
    await from("2001:db8:1:3::1").expect(200);
    await from("203.0.113.7").expect(200);
  });

  it("do not believe an invented address anywhere else", async () => {
    await start({});
    await get("/api/test/two", { "x-real-ip": "203.0.113.1" }).expect(200);
    await get("/api/test/two", { "x-real-ip": "203.0.113.2" }).expect(200);
    await get("/api/test/two", { "x-real-ip": "203.0.113.3" }).expect(429);
  });

  it("keep no address in the database", async () => {
    const database = createMemoryDatabase();
    const hit = vi.spyOn(database.repositories.rateLimits, "hit");
    await start({ database, settings: { isOnVercel: true } });
    await get("/api/test/two", { "x-real-ip": "203.0.113.7" }).expect(200);
    expect(hit.mock.calls[0]?.[0].bucket).toMatch(/^two:[0-9a-f]{64}$/);
  });

  it("say so when the database does not answer", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const database = createMemoryDatabase();
    vi.spyOn(database.repositories.rateLimits, "hit").mockRejectedValue(new Error("no connection"));
    await start({ database });
    const answer = await get("/api/test/two").expect(503);
    expect(errorSchema.parse(answer.body).error.code).toBe("unavailable");
  });
});

describe("the version of the phone app", () => {
  it("is fine when it is new enough, unknown or not sent", async () => {
    await start({ settings: { oldestAppVersion: "1.2.0" } });
    await get("/api/test/free", { "X-App-Version": "1.2.0" }).expect(200);
    await get("/api/test/free", { "X-App-Version": "what" }).expect(200);
    await get("/api/test/free").expect(200);
  });

  it("gets a clear answer when it is too old", async () => {
    await start({ settings: { oldestAppVersion: "1.2.0" } });
    const answer = await get("/api/test/free", { "X-App-Version": "1.1.9" }).expect(426);
    expect(errorSchema.parse(answer.body).error).toMatchObject({
      code: "update_required",
      message: "This version of the app is too old. Please install the new one.",
    });
  });
});
