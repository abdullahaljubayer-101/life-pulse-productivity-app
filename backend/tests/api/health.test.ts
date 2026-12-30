import { Logger } from "@nestjs/common";
import { errorSchema, healthSchema } from "@life-pulse/shared";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { startApp } from "../helpers/start-app.ts";

describe("GET /api/health", () => {
  it("answers when the database answers, and never from a cache", async () => {
    const database = createMemoryDatabase();
    const check = vi.spyOn(database, "check");
    const app = await startApp({ database });
    const answer = await request(app.getHttpServer()).get("/api/health").expect(200);
    expect(healthSchema.parse(answer.body)).toMatchObject({ status: "ok", database: "memory" });
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(check).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it("says so when the database does not answer, without its message", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const database = { ...createMemoryDatabase(), check: () => Promise.reject(new Error("connect to 10.0.0.1 failed")) };
    const app = await startApp({ database });
    const answer = await request(app.getHttpServer()).get("/api/health").expect(503);
    expect(errorSchema.parse(answer.body).error.code).toBe("unavailable");
    expect(answer.text).not.toContain("10.0.0.1");
    await app.close();
  });
});
