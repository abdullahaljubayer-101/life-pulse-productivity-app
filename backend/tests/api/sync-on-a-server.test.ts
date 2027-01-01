import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { dayIn, newId, syncAnswerSchema } from "@life-pulse/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import { createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import { openPhone } from "../helpers/devices.ts";
import { OfflinePhone } from "../helpers/offline-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// Only a real server works on several requests at the same moment.
describe.skipIf(!testServerUrl)("phones that send at the same moment", () => {
  let prepared: Awaited<ReturnType<typeof createPreparedDatabase>>;
  let app: INestApplication<Server>;
  const auth = new MemoryAuthProvider();
  beforeAll(async () => {
    prepared = await createPreparedDatabase(testServerUrl!);
    const db = createKyselyForPool(createPool({ url: prepared.appUrl, caCertificate: undefined, maxConnections: 5 }, () => {}));
    await migrateToLatest(db);
    app = await startApp({ database: createPostgresDatabase(db), auth });
  });
  afterAll(async () => {
    await app.close();
    await prepared.drop();
  });

  it("count every change once, wait for each other, and end with the same", async () => {
    const today = dayIn("Asia/Dhaka", new Date());
    const web = await signedIn(app, auth, "tisha");
    const { id: water } = (await web.send("post", "/habits", { name: "Water", goal: 99 })).body as { id: string };
    const phones: OfflinePhone[] = [];
    for (let count = 0; count < 2; count += 1) phones.push(new OfflinePhone(await signedIn(app, auth, "tisha", openPhone(app))));
    for (const phone of phones) await phone.sync();
    const project = phones[0]!.do("project.add", { name: "Trip" });
    for (const phone of phones) {
      for (let count = 0; count < 15; count += 1) {
        phone.do("habit.tap", { day: today, add: 1 }, water);
        phone.do("todo.add", { title: `${count}`, projectId: phone === phones[0] ? project : null });
      }
    }

    // Each phone sends everything three times at once, because it thinks that the answer got lost. And the website is open too.
    const answers = await Promise.all([
      ...phones.flatMap((phone) => [1, 2, 3].map(() => phone.ask(phone.waiting))),
      ...Array.from({ length: 10 }, () => web.send("post", `/habits/${water}/days/${today}/taps`, { tapId: newId(), add: 1 })),
      web.send("delete", "/me/sample-data"),
    ]);
    expect(answers.map(({ status }) => status).filter((status) => status >= 400)).toEqual([]);
    for (const answer of answers.slice(0, 6)) {
      expect(syncAnswerSchema.parse(answer.body).results.every(({ result }) => result === "saved")).toBe(true);
    }

    for (const phone of phones) await phone.sync();
    expect(phones[0]!.saved.habitDays.get(water)!.get(today)!.count).toBe(40);
    expect(phones[0]!.saved.todos.size).toBe(30);
    expect(phones[0]!.saved).toEqual(phones[1]!.saved);
  });
});
