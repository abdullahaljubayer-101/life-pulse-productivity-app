import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { groupPageSchema, groupRoom, groupsSchema, inviteSchema, mostGuests, projectPageSchema, projectSchema, projectsSchema, todoSchema } from "@life-pulse/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import { createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import { openBrowser, openGuestTab, type Device } from "../helpers/devices.ts";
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

  it("never bring more guests into a demo than there is room for, whichever group they come to", async () => {
    const nadia = openBrowser(app);
    await nadia.send("post", "/demo", {});
    const codes = [(await make(nadia)).code, (await make(nadia)).code];
    const answers = await Promise.all(Array.from({ length: 12 }, (_, place) => openGuestTab(app, openBrowser(app)).send("post", "/demo/join", { code: codes[place % 2], name: "Sam" })));
    expect([count(answers.map(({ status }) => status), 200), count(answers.map(({ status }) => status), 403)]).toEqual([mostGuests, 12 - mostGuests]);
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

  it("lose nothing when a project is shared, given back and changed in between", async () => {
    const [owner, second, third] = people.slice(-3) as [Device, Device, Device];
    const { id: group, code } = await make(owner);
    for (const device of [second, third]) await join(device, code);
    const project = projectSchema.parse((await second.send("post", "/projects", { name: "Trip" })).body).id;
    const todo = todoSchema.parse((await second.send("post", "/todos", { title: "Tent", projectId: project })).body).id;
    for (let round = 0; round < 6; round++) {
      const title = `Tent ${round}`;
      const isShared = round % 2 === 1;
      const answers = await Promise.all([
        isShared ? owner.send("delete", `/projects/${project}/group`) : second.send("put", `/projects/${project}/group`, { groupId: group }),
        second.send("patch", `/todos/${todo}`, { title }),
        second.send("post", "/todos", { title: `New ${round}`, projectId: project }),
        ...[1, 2, 3].map(() => third.send("patch", `/projects/${project}`, { name: title })),
      ]);
      // For the third person, the project is there or not. Everything else always works.
      expect(answers.slice(0, 3).map(({ status }) => status)).toEqual([200, 200, 201]);
      for (const { status } of answers.slice(3)) expect([200, 404]).toContain(status);
      const page = projectPageSchema.parse((await second.send("get", `/projects/${project}`)).body);
      expect(page.project.group?.id ?? null).toBe(isShared ? null : group);
      expect(page.todos).toHaveLength(round + 2);
      expect(page.todos.every((one) => (one.group === null) === isShared)).toBe(true);
      expect(page.todos.some((one) => one.title === title)).toBe(true);
    }
    await owner.send("delete", `/groups/${group}`);
  });

  it("can work on, while somebody who has shared much deletes the account", async () => {
    const [leaving, ...others] = people.slice(0, 4) as [Device, ...Device[]];
    const groups = await Promise.all([1, 2, 3].map(() => make(others[0]!)));
    for (const { code } of groups) for (const device of [leaving, ...others.slice(1)]) await join(device, code);
    const projects = await Promise.all(groups.map(async ({ id }) => projectSchema.parse((await leaving.send("post", "/projects", { name: "Trip", groupId: id })).body).id));
    const work = () => projects.flatMap((projectId) => others.map((device) => device.send("post", "/todos", { title: "x", projectId })));
    const [deleted, ...answers] = await Promise.all([leaving.send("post", "/me/delete", { password: "right password 1" }), ...work(), ...work(), ...work()]);
    expect(deleted.status).toBe(200);
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([201]));
    const left = projectsSchema.parse((await others[1]!.send("get", "/projects")).body).projects.filter(({ id }) => projects.includes(id));
    expect(left.map(({ sharedBy, todoCount }) => [sharedBy, todoCount])).toEqual([[null, 9], [null, 9], [null, 9]]);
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
