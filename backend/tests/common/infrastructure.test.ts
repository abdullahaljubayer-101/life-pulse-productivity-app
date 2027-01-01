import { Logger } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { describe, expect, it, vi } from "vitest";
import { ConfigModule, SETTINGS } from "../../src/config/config.module.ts";
import { readSettings, type Settings } from "../../src/config/settings.ts";
import { InfrastructureModule } from "../../src/infrastructure/infrastructure.module.ts";
import type { Database } from "../../src/ports/database.ts";
import type { RealtimeBroadcaster } from "../../src/ports/realtime-broadcaster.ts";
import * as tokens from "../../src/ports/tokens.ts";

const { DATABASE } = tokens;
const withoutCompany: symbol[] = [DATABASE, tokens.BACKGROUND_TASKS];
const companies = Object.values(tokens).filter((token) => !withoutCompany.includes(token));

const start = (change: Partial<Settings> = {}) =>
  Test.createTestingModule({ imports: [ConfigModule, InfrastructureModule] })
    .overrideProvider(SETTINGS)
    .useValue({ ...readSettings({}), ...change })
    .compile();

describe("the choice of adapters", () => {
  it("is all in memory on a computer without settings", async () => {
    const module = await start();
    expect(module.get<Database>(DATABASE).kind).toBe("memory");
    for (const token of companies) {
      // Emails go into a folder, where a person can read the code.
      const kind = token === tokens.EMAIL_SENDER ? "Folder" : "Memory";
      expect(module.get<object>(token).constructor.name).toBe(`${kind}${token.description}`);
    }
  });

  it("is Postgres as soon as there is an address", async () => {
    const database = { url: "postgresql://nobody@localhost:1/none", caCertificate: undefined, maxConnections: 1 };
    const module = await start({ database });
    expect(module.get<Database>(DATABASE).kind).toBe("postgres");
    await module.close();
  });

  it("is Supabase and Gmail as soon as their settings are there, also on a computer", async () => {
    const module = await start({
      supabase: { url: "https://ref.supabase.co", secretKey: "sb_secret_0123456789" },
      realtime: { url: "https://ref.supabase.co", secretKey: "sb_secret_0123456789", jwtSecret: "j".repeat(40), publishableKey: "sb_publishable_0123456789" },
      gmail: { user: "life-pulse@example.com", appPassword: "abcdefghijklmnop" },
    });
    const names = [tokens.AUTH_PROVIDER, tokens.FILE_STORAGE, tokens.EMAIL_SENDER, tokens.REALTIME_BROADCASTER].map(
      (token) => module.get<object>(token).constructor.name,
    );
    expect(names).toEqual(["SupabaseAuthProvider", "SupabaseFileStorage", "SmtpEmailSender", "SupabaseRealtimeBroadcaster"]);
  });

  it("names in the log of the live site what is not set up, and starts without it", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockReturnValue();
    const module = await start({ isOnVercel: true, cronSecret: "0123456789abcdef" });
    await module.init();
    expect(JSON.stringify(warn.mock.calls)).toContain("SUPABASE_SECRET_KEY");
    expect(JSON.stringify(warn.mock.calls)).toContain("GMAIL_USER");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("CRON_SECRET");
    warn.mockRestore();
  });

  // Otherwise the live site would take accounts and payments that are gone after a few minutes.
  it("is never a pretended company on the live site", async () => {
    const module = await start({ isOnVercel: true });
    for (const token of companies.filter((one) => one !== tokens.REALTIME_BROADCASTER)) {
      const service = module.get<Record<string, () => Promise<unknown>>>(token);
      expect(Object.keys(service).length).toBeGreaterThan(0);
      for (const call of Object.values(service)) await expect(call()).rejects.toMatchObject({ code: "unavailable" });
    }
  });

  it("has no live messages on the live site without their keys, and saving a message is no error", async () => {
    const live = (await start({ isOnVercel: true })).get<RealtimeBroadcaster>(tokens.REALTIME_BROADCASTER);
    expect(live.address).toBeNull();
    await expect(live.send("life-pulse:one:key", "message", {})).resolves.toBeUndefined();
  });
});
