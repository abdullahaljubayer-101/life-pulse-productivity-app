import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";
import { ConfigModule, SETTINGS } from "../../src/config/config.module.ts";
import { readSettings, type Settings } from "../../src/config/settings.ts";
import { InfrastructureModule } from "../../src/infrastructure/infrastructure.module.ts";
import type { Database } from "../../src/ports/database.ts";
import * as tokens from "../../src/ports/tokens.ts";

const { DATABASE, ...companies } = tokens;

const start = (change: Partial<Settings> = {}) =>
  Test.createTestingModule({ imports: [ConfigModule, InfrastructureModule] })
    .overrideProvider(SETTINGS)
    .useValue({ ...readSettings({}), ...change })
    .compile();

describe("the choice of adapters", () => {
  it("is all in memory on a computer without settings", async () => {
    const module = await start();
    expect(module.get<Database>(DATABASE).kind).toBe("memory");
    for (const token of Object.values(companies)) {
      expect(module.get<object>(token).constructor.name).toBe(`Memory${token.description}`);
    }
  });

  it("is Postgres as soon as there is an address", async () => {
    const database = { url: "postgresql://nobody@localhost:1/none", caCertificate: undefined, maxConnections: 1 };
    const module = await start({ database });
    expect(module.get<Database>(DATABASE).kind).toBe("postgres");
    await module.close();
  });

  // Otherwise the live site would take accounts and payments that are gone after a few minutes.
  it("is never a pretended company on the live site", async () => {
    const module = await start({ isOnVercel: true });
    for (const token of Object.values(companies)) {
      const service = module.get<Record<string, () => Promise<unknown>>>(token);
      expect(Object.keys(service).length).toBeGreaterThan(0);
      for (const call of Object.values(service)) await expect(call()).rejects.toMatchObject({ code: "unavailable" });
    }
  });
});
