import { describe, expect, it } from "vitest";
import { describeMissingParts, readMigrationSettings, readSettings } from "../../src/config/settings.ts";

const secret = "f".repeat(64);
const certificate = "-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----";
const remote = "postgresql://life_pulse_app.ref:p4ssw0rd@pooler.example.com:6543/postgres";
const supabase = { SUPABASE_URL: "https://ref.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_0123456789" };
const realtime = { SUPABASE_JWT_SECRET: "j".repeat(40), SUPABASE_PUBLISHABLE_KEY: "sb_publishable_0123456789" };
const gmail = { GMAIL_USER: "life-pulse@example.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" };
const live = { VERCEL: "1", DATABASE_URL: remote, DATABASE_CA_CERT: certificate, SECRET_KEY: secret };

describe("settings", () => {
  it("are not needed on a computer", () => {
    expect(readSettings({})).toMatchObject({ isOnVercel: false, port: 3001, database: undefined });
    expect(readSettings({}).secretKey).not.toBe(readSettings({}).secretKey);
  });

  it("are complete on Vercel, and a certificate on one line works", () => {
    expect(readSettings(live)).toMatchObject({
      isOnVercel: true,
      secretKey: secret,
      database: { url: remote, caCertificate: "-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----" },
    });
  });

  it("for accounts can wait, and the live API says which parts do not work without them", () => {
    expect(describeMissingParts(readSettings(live))).toEqual([
      "sign-in and photos (SUPABASE_URL, SUPABASE_SECRET_KEY)",
      "live messages (SUPABASE_JWT_SECRET, SUPABASE_PUBLISHABLE_KEY)",
      "emails with codes (GMAIL_USER, GMAIL_APP_PASSWORD)",
      "the nightly cleanup (CRON_SECRET)",
    ]);
    const complete = readSettings({ ...live, ...supabase, ...realtime, ...gmail, CRON_SECRET: secret });
    expect(describeMissingParts(complete)).toEqual([]);
    expect(complete.gmail).toEqual({ user: "life-pulse@example.com", appPassword: "abcdefghijklmnop" });
  });

  it.each([
    ["DATABASE_URL", { ...live, DATABASE_URL: "" }],
    ["DATABASE_URL", { ...live, DATABASE_URL: "https://example.com" }],
    ["DATABASE_CA_CERT", { ...live, DATABASE_CA_CERT: undefined }],
    ["DATABASE_CA_CERT", { DATABASE_URL: remote }],
    ["SECRET_KEY", { ...live, SECRET_KEY: undefined }],
    ["SECRET_KEY", { ...live, SECRET_KEY: "short" }],
    ["SUPABASE_SECRET_KEY", { ...live, SUPABASE_URL: supabase.SUPABASE_URL }],
    ["SUPABASE_URL", { ...live, SUPABASE_SECRET_KEY: supabase.SUPABASE_SECRET_KEY }],
    ["SUPABASE_URL", { ...live, ...supabase, SUPABASE_URL: "ref.supabase.co" }],
    ["SUPABASE_PUBLISHABLE_KEY", { ...live, ...supabase, SUPABASE_JWT_SECRET: realtime.SUPABASE_JWT_SECRET }],
    ["SUPABASE_JWT_SECRET", { ...live, ...supabase, SUPABASE_PUBLISHABLE_KEY: realtime.SUPABASE_PUBLISHABLE_KEY }],
    ["SUPABASE_JWT_SECRET", { ...live, ...supabase, ...realtime, SUPABASE_JWT_SECRET: "jjjj" }],
    ["SUPABASE_URL", { ...live, ...realtime }],
    ["GMAIL_APP_PASSWORD", { ...live, GMAIL_USER: gmail.GMAIL_USER }],
    ["GMAIL_USER", { ...live, GMAIL_APP_PASSWORD: gmail.GMAIL_APP_PASSWORD }],
    ["CRON_SECRET", { ...live, CRON_SECRET: "two words are not one header" }],
  ])("stop the API when %s is missing or wrong, and never show a value", (name, variables) => {
    const read = () => readSettings(variables);
    expect(read).toThrow(`These settings are missing or wrong: ${name}`);
    expect(read).not.toThrow(/p4ssw0rd|short|example\.com|sb_secret|abcd|jjjj|sb_publishable|two words/);
  });

  it("for migrations need a certificate too, except on this computer", () => {
    const local = "postgresql://postgres:postgres@localhost:5432/postgres";
    expect(readMigrationSettings({ MIGRATION_DATABASE_URL: local })).toMatchObject({ url: local, maxConnections: 1 });
    expect(() => readMigrationSettings({ MIGRATION_DATABASE_URL: remote })).toThrow("DATABASE_CA_CERT");
    expect(() => readMigrationSettings({})).toThrow("MIGRATION_DATABASE_URL");
  });
});
