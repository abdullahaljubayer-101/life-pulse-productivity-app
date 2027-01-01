import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { groupPageSchema, groupRoom, groupsSchema, inviteSchema } from "@life-pulse/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import { createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import type { Device } from "../helpers/devices.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// Only a real server works on several requests at the same moment.
describe.skipIf(!testServerUrl)("people who do something in a group at the same moment", () => {
  let prepared: Awaited<ReturnType<typeof createPreparedDatabase>>;
  let app: INestApplication<Server>;
  let people: Device[];
  const auth = new MemoryAuthProvider();
  beforeAll(async () => {
    prepared = await createPreparedDatabase(testServerUrl!);
    const db = createKyselyForPool(createPool({ url: prepared.appUrl, caCertificate: undefined, maxConnections: 8 }, () => {}));
    await migrateToLatest(db);
    app = await startApp({ database: createPostgresDatabase(db), auth });
    people = [];
    for (let count = 0; count < 13; count++) people.push(await signedIn(app, auth, `person-${count}`));
  });
  afterAll(async () => {
    await app.close();
    await prepared.drop();
  });

  const make = async (device: Device) => {
    const { group } = groupPageSchema.parse((await device.send("post", "/groups", { name: "Team" })).body);
    const { code } = inviteSchema.parse((await device.send("put", `/groups/${group.id}/invite`)).body);
    return { id: group.id, code };
  };
  const join = async (device: Device, code: string) => (await device.send("post", "/invites/join", { code })).status;
  const show = async (device: Device, id: string) => groupPageSchema.parse((await device.send("get", `/groups/${id}`)).body).group;
  const count = (answers: number[], status: number) => answers.filter((one) => one === status).length;

  it("get one link, and only as many come in as there is room", async () => {
    const [owner, ...others] = people as [Device, ...Device[]];
    const { id, code } = await make(owner);
    const answers = await Promise.all(others.map((device) => join(device, code)));
    expect([count(answers, 200), count(answers, 403)]).toEqual([groupRoom.members - 1, others.length - groupRoom.members + 1]);
    expect((await show(owner, id)).members).toHaveLength(groupRoom.members);
    const member = others[answers.indexOf(200)]!;
    await owner.send("delete", `/groups/${id}/invite`);
    const links = await Promise.all([owner, member, owner].map((device) => device.send("put", `/groups/${id}/invite`)));
    expect(new Set(links.map(({ body }) => inviteSchema.parse(body).code)).size).toBe(1);
  });

  it("always leave a group with exactly one owner, or none at all", async () => {
    const [owner, second, third] = people.slice(-3) as [Device, Device, Device];
    for (let round = 0; round < 5; round++) {
      const { id, code } = await make(owner);
      for (const device of [second, third]) expect(await join(device, code)).toBe(200);
      const secondId = (await show(second, id)).members[1]!.id;
      const [left, other] = await Promise.all([
        owner.send("post", `/groups/${id}/leave`, { newOwnerId: secondId }),
        second.send("post", `/groups/${id}/leave`, {}),
      ]);
      // Whoever comes second sees what the first one did.
      expect([left.status, other.status].sort()).toEqual([200, 400]);
      const { members } = await show(third, id);
      expect(members.filter(({ isOwner }) => isOwner)).toHaveLength(1);
      await Promise.all([owner, second, third].map((device) => device.send("delete", `/groups/${id}`)));
    }
  });

  it("can delete two accounts of one group at once", async () => {
    const [owner, second, third] = people.slice(-3) as [Device, Device, Device];
    const made = [await make(owner), await make(second)];
    for (const device of [owner, second, third]) for (const { code } of made) expect(await join(device, code)).toBe(200);
    const answers = await Promise.all([owner, second].map((device) => device.send("post", "/me/delete", { password: "right password 1" })));
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    const { groups } = groupsSchema.parse((await third.send("get", "/groups")).body);
    const last = groups.filter(({ id }) => made.some((one) => one.id === id));
    expect(last.map(({ isOwner, members }) => [isOwner, members.length])).toEqual([[true, 1], [true, 1]]);
  });
});
