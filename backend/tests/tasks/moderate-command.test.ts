import { spawn } from "node:child_process";
import { join } from "node:path";
import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import { createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import type { Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// The real command, as somebody types it in a terminal, with the real database of the API.
describe.skipIf(!testServerUrl)("npm run moderate", () => {
  let prepared: Awaited<ReturnType<typeof createPreparedDatabase>>;
  let app: INestApplication<Server>;
  let [tisha, rafi]: Device[] = [];
  let group: string;
  beforeAll(async () => {
    prepared = await createPreparedDatabase(testServerUrl!);
    const db = createKyselyForPool(createPool({ url: prepared.appUrl, caCertificate: undefined, maxConnections: 4 }, () => {}));
    await migrateToLatest(db);
    const auth = new MemoryAuthProvider();
    app = await startApp({ database: createPostgresDatabase(db), auth });
    [tisha, rafi] = [await signedIn(app, auth, "tisha"), await signedIn(app, auth, "rafi")];
    group = await makeGroup(tisha, rafi);
  });
  afterAll(async () => {
    await app.close();
    await prepared.drop();
  });

  const run = (words: string[], typed: string) =>
    new Promise<{ code: number | null; output: string }>((resolve) => {
      const child = spawn(process.execPath, [join(import.meta.dirname, "../../scripts/moderate.ts"), ...words], {
        env: { PATH: process.env.PATH, MIGRATION_DATABASE_URL: prepared.appUrl },
      });
      let output = "";
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (part: Buffer) => (output += part.toString()));
      child.on("close", (code) => resolve({ code, output }));
      child.stdin.end(`${typed}\n`);
    });

  it("shows a message, and deletes it only after a yes", async () => {
    const { id } = await say(rafi!, group, "Something bad");
    expect(await run(["show", group, id], "")).toMatchObject({ code: 0, output: expect.stringContaining("Text: Something bad") as string });
    const refused = await run(["delete-message", group, id], "y");
    expect(refused.output).toMatch(/Nobody can bring it back\.\n\nType "yes" to do it: Nothing was changed\./);
    expect(texts(await read(tisha!, group))).toEqual(["Something bad"]);
    expect((await run(["delete-message", group, id], "yes")).output).toContain("The message is deleted.");
    expect(texts(await read(tisha!, group))).toEqual(["(deleted)"]);
    expect(await run(["delete-message", group, id], "yes")).toMatchObject({ code: 1, output: "This message was deleted before.\n" });
  }, 60_000);

  it("locks an account and opens it again", async () => {
    const id = await idOf(rafi!);
    expect((await run(["lock", id], "yes")).output).toContain("The account is locked.");
    expect((await rafi!.send("get", "/me")).status).toBe(401);
    expect((await run(["unlock", id], "yes")).output).toContain("The account is open again.");
    expect((await run([], "")).output).toContain("unlock <id of the person>");
    expect(await run(["lock", "nonsense"], "yes")).toMatchObject({ code: 1 });
  }, 60_000);
});
