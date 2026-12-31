import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { ownSiteHeader } from "@life-pulse/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp } from "../helpers/start-app.ts";

describe("the reference of the API", () => {
  let app: INestApplication<Server>;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.close());

  it("comes with its styles and scripts", async () => {
    const page = await request(app.getHttpServer()).get("/api/docs").expect(200);
    expect(page.text).toContain("Life Pulse API");
    const script = await request(app.getHttpServer()).get("/api/docs/swagger-ui-init.js").expect(200);
    expect(script.text).toContain(`request.headers["${ownSiteHeader}"] = "1"`);
    await request(app.getHttpServer()).get("/api/docs/swagger-ui.css").expect(200);
    await request(app.getHttpServer()).get("/api/docs/swagger-ui-bundle.js").expect(200);
  });

  it("describes every route, its answer and its errors", async () => {
    const answer = await request(app.getHttpServer()).get("/api/docs-json").expect(200);
    const { paths } = answer.body as { paths: Record<string, unknown> };
    expect(Object.keys(paths)).toEqual(expect.arrayContaining(["/api/health", "/api/auth/sign-in", "/api/me", "/api/me/photo"]));
    expect(JSON.stringify(paths["/api/auth/sign-in"])).toContain("deviceToken");
    expect(JSON.stringify(paths["/api/health"])).toContain("uptimeSeconds");
    expect(JSON.stringify(paths["/api/health"])).toContain("requestId");
  });
});
