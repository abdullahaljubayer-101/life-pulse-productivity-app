import { describe, expect, it } from "vitest";
import { readMigrationSettings, readSettings } from "../../src/config/settings.ts";

const secret = "f".repeat(64);
const certificate = "-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----";
const remote = "postgresql://life_pulse_app.ref:p4ssw0rd@pooler.example.com:6543/postgres";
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

  it.each([
    ["DATABASE_URL", { ...live, DATABASE_URL: "" }],
    ["DATABASE_URL", { ...live, DATABASE_URL: "https://example.com" }],
    ["DATABASE_CA_CERT", { ...live, DATABASE_CA_CERT: undefined }],
    ["DATABASE_CA_CERT", { DATABASE_URL: remote }],
    ["SECRET_KEY", { ...live, SECRET_KEY: undefined }],
    ["SECRET_KEY", { ...live, SECRET_KEY: "short" }],
  ])("stop the API when %s is missing or wrong, and never show a value", (name, variables) => {
    const read = () => readSettings(variables);
    expect(read).toThrow(`These settings are missing or wrong: ${name}`);
    expect(read).not.toThrow(/p4ssw0rd|short|example\.com/);
  });

  it("for migrations need a certificate too, except on this computer", () => {
    const local = "postgresql://postgres:postgres@localhost:5432/postgres";
    expect(readMigrationSettings({ MIGRATION_DATABASE_URL: local })).toMatchObject({ url: local, maxConnections: 1 });
    expect(() => readMigrationSettings({ MIGRATION_DATABASE_URL: remote })).toThrow("DATABASE_CA_CERT");
    expect(() => readMigrationSettings({})).toThrow("MIGRATION_DATABASE_URL");
  });
});
