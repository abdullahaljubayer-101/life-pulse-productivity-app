import type { Server } from "node:http";
import { Body, Controller, Get, Logger, Post, type INestApplication } from "@nestjs/common";
import { errorSchema, ownSiteHeader } from "@life-pulse/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../../src/common/errors/app-error.ts";
import { Public } from "../../src/sessions/session.guard.ts";
import { startApp } from "../helpers/start-app.ts";

const personSchema = z.object({
  name: z.string("Please enter a name.").trim().min(1, "Please enter a name."),
  address: z.object({ city: z.string("Please enter a city.") }),
});

/** Routes that fail in every way that a real one could. */
@Controller("test")
@Public()
class TestController {
  @Post("people")
  create(@Body({ schema: personSchema }) person: z.infer<typeof personSchema>) {
    return person;
  }

  @Get("known")
  known() {
    throw new AppError("too_many_requests", "Please wait a minute.", { retryAfterSeconds: 60 });
  }

  @Get("database")
  database() {
    const error = new Error('duplicate key: "nadia@example.com"');
    throw Object.assign(error, { severity: "ERROR", code: "23505" });
  }
}

describe("errors", () => {
  let app: INestApplication<Server>;
  const log = vi.spyOn(Logger.prototype, "error");
  beforeAll(async () => {
    app = await startApp({ controllers: [TestController] });
  });
  beforeEach(() => void log.mockReturnValue());
  afterEach(() => void log.mockReset());
  afterAll(() => app.close());

  const post = (body: object | string) =>
    request(app.getHttpServer()).post("/api/test/people").set({ "Content-Type": "application/json", [ownSiteHeader]: "1" }).send(body);
  const get = (path: string) => request(app.getHttpServer()).get(path);

  it("name each wrong input", async () => {
    const answer = await post({ name: " ", address: {} }).expect(400);
    expect(errorSchema.parse(answer.body).error).toMatchObject({
      code: "invalid_input",
      message: "Please check the marked fields.",
      fields: { name: "Please enter a name.", "address.city": "Please enter a city." },
    });
  });

  // A real Postgres would answer with an error of its own.
  it("refuse a character that nobody can see in every text, also deep inside", async () => {
    for (const [body, field] of [
      [{ name: "a\0b", address: { city: "Dhaka" } }, "name"],
      [{ name: "Tisha", address: { city: "\0" } }, "address.city"],
    ] as const) {
      const answer = await post(body).expect(400);
      expect(errorSchema.parse(answer.body).error).toMatchObject({
        code: "invalid_input",
        fields: { [field]: "Please remove the character that nobody can see." },
      });
    }
  });

  it("do not happen with a right input, and unknown fields are left out", async () => {
    const answer = await post({ name: " Nadia ", address: { city: "Dhaka" }, isAdmin: true }).expect(201);
    expect(answer.body).toEqual({ name: "Nadia", address: { city: "Dhaka" } });
  });

  it.each([
    ["broken JSON", () => post('{"name":'), 400, "invalid_input"],
    ["a body that is too large", () => post({ name: "x".repeat(200_000) }), 413, "too_large"],
    ["an unknown address", () => get("/api/unknown"), 404, "not_found"],
    ["an address that cannot be read", () => get("/api/%ZZ"), 400, "invalid_input"],
  ])("have the same format for %s", async (_name, send, status, code) => {
    const answer = await send().expect(status);
    const { error } = errorSchema.parse(answer.body);
    expect(error.code).toBe(code);
    expect(answer.headers["x-request-id"]).toBe(error.requestId);
    expect(log).not.toHaveBeenCalled();
  });

  it("say when to try again", async () => {
    const answer = await get("/api/test/known").expect(429);
    expect(answer.headers["retry-after"]).toBe("60");
    expect(errorSchema.parse(answer.body).error.message).toBe("Please wait a minute.");
  });

  it("never show or log what the database says, but the log leads to the place", async () => {
    const answer = await get("/api/test/database").expect(500);
    const { error } = errorSchema.parse(answer.body);
    expect(error.message).toBe("Something went wrong on our side. Please try again.");
    expect(answer.text).not.toMatch(/nadia|duplicate|23505|stack/i);

    expect(log).toHaveBeenCalledTimes(1);
    const line = JSON.stringify(log.mock.calls[0]);
    expect(line).toContain(error.requestId);
    expect(line).toContain("23505");
    expect(line).toContain("errors.test.ts");
    expect(line).not.toContain("nadia");
  });
});
