import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { codeSentSchema, profileSchema } from "@life-pulse/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import { SupabaseAuthProvider } from "../../src/adapters/supabase/auth-provider.ts";
import { SupabaseFileStorage } from "../../src/adapters/supabase/file-storage.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import { codeFor, openBrowser, openPhone, WhoController } from "../helpers/devices.ts";
import { aPhoto } from "../helpers/photos.ts";
import { startApp } from "../helpers/start-app.ts";
import { createTestBucket, hasSupabaseServers, startProject, testSecretKey } from "../helpers/supabase-servers.ts";

/** The whole way of a person with the same servers as on the live site, only the emails go nowhere. */
describe.skipIf(!testServerUrl || !hasSupabaseServers)("with Postgres, Supabase Auth and Supabase Storage", () => {
  const emails = new MemoryEmailSender();
  const email = `tisha-${crypto.randomUUID()}@example.com`;
  const [first, second] = ["right password 1", "another password 2"];

  let prepared: Awaited<ReturnType<typeof createPreparedDatabase>>;
  let project: Awaited<ReturnType<typeof startProject>>;
  let auth: SupabaseAuthProvider;
  let app: INestApplication<Server>;
  beforeAll(async () => {
    [prepared, project] = await Promise.all([createPreparedDatabase(testServerUrl!), startProject()]);
    const db = createKyselyForPool(createPool({ url: prepared.appUrl, caCertificate: undefined, maxConnections: 3 }, () => {}));
    await migrateToLatest(db);
    const options = { url: project.url, secretKey: testSecretKey };
    auth = new SupabaseAuthProvider(options);
    const files = new SupabaseFileStorage(options, await createTestBucket(project.url));
    app = await startApp({ controllers: [WhoController], database: createPostgresDatabase(db), auth, emails, files });
  });
  afterAll(async () => {
    await app.close();
    project.close();
    await prepared.drop();
  });

  const backgroundIsDone = () => app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();

  it("somebody signs up, adds a photo, changes the password, deletes the account, and comes back", async () => {
    const [browser, phone] = [openBrowser(app), openPhone(app)];
    const { codeId } = codeSentSchema.parse((await browser.send("post", "/auth/sign-up", { email, name: "Tisha" })).body);
    const code = await codeFor(app, emails, email);
    await browser.send("post", "/auth/sign-up/confirm", { codeId, code, password: first });
    await phone.send("post", "/auth/sign-in", { email, password: first });
    expect([await browser.who(), await phone.who()]).toEqual(["Tisha", "Tisha"]);

    const { photoUrl } = profileSchema.parse((await phone.upload("/me/photo", await aPhoto())).body);
    const photo = await fetch(photoUrl!);
    expect([photo.status, photo.headers.get("content-type")]).toEqual([200, "image/webp"]);

    await browser.send("put", "/me/password", { currentPassword: first, newPassword: second });
    expect([await browser.who(), await phone.who()]).toEqual(["Tisha", null]);
    expect(await auth.checkPassword(email, first)).toBeNull();

    await browser.send("post", "/me/delete", { password: second });
    await backgroundIsDone();
    expect(await browser.who()).toBeNull();
    expect((await fetch(photoUrl!)).ok).toBe(false);
    const again = await phone.send("post", "/auth/sign-in", { email, password: second });
    expect(again.body).toMatchObject({ next: "signed_in", isNew: true });
  });

  it("a visitor of the demo gets a private copy with a photo, and leaves nothing behind", async () => {
    const browser = openBrowser(app);
    await browser.send("post", "/demo", {});
    const { photoUrl } = profileSchema.parse((await browser.upload("/me/photo", await aPhoto("png"))).body);
    expect((await fetch(photoUrl!)).ok).toBe(true);
    await browser.send("post", "/auth/sign-out");
    await backgroundIsDone();
    expect((await fetch(photoUrl!)).ok).toBe(false);
  });
});
