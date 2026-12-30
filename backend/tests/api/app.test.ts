import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { healthSchema, helloSchema } from "@life-pulse/shared";
import request from "supertest";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;

beforeAll(async () => {
  app = await startApp();
});

afterAll(() => app.close());

test("says hello", async () => {
  const answer = await request(app.getHttpServer()).get("/api/hello").expect(200);
  expect(helloSchema.parse(answer.body)).toEqual({ message: "Hello from the Life Pulse API" });
});

test("says that it is healthy, and never from a cache", async () => {
  const answer = await request(app.getHttpServer()).get("/api/health").expect(200);
  expect(healthSchema.parse(answer.body).status).toBe("ok");
  expect(answer.headers["cache-control"]).toBe("no-store");
});

test("shows the documentation with its styles and scripts", async () => {
  const page = await request(app.getHttpServer()).get("/api/docs").expect(200);
  expect(page.text).toContain("Life Pulse API");
  await request(app.getHttpServer()).get("/api/docs/swagger-ui.css").expect(200);
  await request(app.getHttpServer()).get("/api/docs/swagger-ui-bundle.js").expect(200);
});

test("describes every route and its answer", async () => {
  const answer = await request(app.getHttpServer()).get("/api/docs-json").expect(200);
  const { paths } = answer.body as { paths: Record<string, unknown> };
  expect(Object.keys(paths).sort()).toEqual(["/api/health", "/api/hello"]);
  expect(JSON.stringify(paths["/api/health"])).toContain("uptimeSeconds");
  expect(JSON.stringify(paths["/api/health"])).toContain("requestId");
});
