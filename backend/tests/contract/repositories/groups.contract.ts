import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { StoredGroup } from "../../../src/ports/group-repository.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aGroup, aGuest, aPerson, aSamplePerson, aVisit, aVisitor, minutesLater, noon } from "../../helpers/people.ts";
import { aProject, aTodo } from "../../helpers/todos.ts";

export function describeGroups(current: () => Database) {
  describe("groups", () => {
    const own = () => current().repositories;
    let [tisha, rafi, imran, stranger]: User[] = [];
    let group: StoredGroup;
    beforeEach(async () => {
      [tisha, rafi, imran, stranger] = ["Tisha", "Rafi", "Imran", "Stranger"].map((name) => aPerson({ name }));
      for (const person of [tisha!, rafi!, imran!, stranger!]) await own().users.create(person);
      group = aGroup();
      await own().groups.add(group, [
        { userId: tisha!.id, role: "owner", joinedAt: noon },
        { userId: rafi!.id, role: "member", joinedAt: minutesLater(1) },
      ]);
    });
    const rolesIn = async ({ id }: StoredGroup) => (await own().groups.listMembers([id])).map(({ name, role }) => `${name} ${role}`);

    it("are there for their members, and for nobody else", async () => {
      const { groups } = own();
      const ofTisha = { ...group, role: "owner", joinedAt: noon };
      expect(await groups.findOwn(tisha!.id, group.id)).toEqual(ofTisha);
      expect(await groups.listOwn(tisha!.id)).toEqual([ofTisha]);
      expect(await groups.findOwn(rafi!.id, group.id)).toMatchObject({ role: "member", joinedAt: minutesLater(1) });
      expect(await groups.findOwn(stranger!.id, group.id)).toBeNull();
      expect(await groups.listOwn(stranger!.id)).toEqual([]);
      expect(await groups.findOwn(tisha!.id, randomUUID())).toBeNull();
      expect(await groups.listMembers([])).toEqual([]);
      expect(await groups.listMembers([group.id])).toEqual([
        { groupId: group.id, userId: tisha!.id, role: "owner", joinedAt: noon, name: "Tisha", kind: "real" },
        { groupId: group.id, userId: rafi!.id, role: "member", joinedAt: minutesLater(1), name: "Rafi", kind: "real" },
      ]);
    });

    it("change their name and the key of their channel, each alone", async () => {
      const { groups } = own();
      await groups.change(group.id, { name: "Football" });
      await groups.change(group.id, { channelKey: "second" });
      await groups.change(group.id, {});
      expect(await groups.find(group.id)).toEqual({ ...group, name: "Football", channelKey: "second" });
    });

    it("have exactly one owner", async () => {
      const { groups } = own();
      await groups.addMember({ groupId: group.id, userId: imran!.id, role: "member", joinedAt: minutesLater(2) });
      await groups.addMember({ groupId: group.id, userId: imran!.id, role: "member", joinedAt: minutesLater(9) });
      expect(await rolesIn(group)).toEqual(["Tisha owner", "Rafi member", "Imran member"]);
      await groups.setOwner(group.id, imran!.id);
      expect(await rolesIn(group)).toEqual(["Tisha member", "Rafi member", "Imran owner"]);
    });

    it("leave the to-dos of somebody who goes to nobody", async () => {
      const { groups, projects, todos } = own();
      const project = aProject(group);
      await projects.add([project]);
      const [his, hers] = [rafi!, tisha!].map(({ id }) => aTodo(group, { projectId: project.id, assigneeId: id, addedBy: rafi!.id }));
      await todos.add([his!, hers!]);
      expect(await groups.removeMember(group.id, rafi!.id)).toBe(true);
      expect(await groups.removeMember(group.id, rafi!.id)).toBe(false);
      expect(await groups.findOwn(rafi!.id, group.id)).toBeNull();
      expect(await todos.find(group.id, his!.id)).toMatchObject({ assigneeId: null, addedBy: rafi!.id });
      expect(await todos.find(group.id, hers!.id)).toMatchObject({ assigneeId: tisha!.id });
    });

    it("remember who was removed, until somebody takes it back", async () => {
      const { groups } = own();
      await groups.addRemoval(group.id, rafi!.id, noon);
      await groups.addRemoval(group.id, rafi!.id, minutesLater(5));
      expect(await groups.isRemoved(group.id, rafi!.id)).toBe(true);
      expect(await groups.isRemoved(group.id, imran!.id)).toBe(false);
      expect(await groups.listRemovals(group.id)).toEqual([{ userId: rafi!.id, name: "Rafi" }]);
      expect(await groups.takeBackRemoval(group.id, rafi!.id)).toBe(true);
      expect(await groups.takeBackRemoval(group.id, rafi!.id)).toBe(false);
      expect(await groups.isRemoved(group.id, rafi!.id)).toBe(false);
    });

    it("have one link, and a new one takes its place", async () => {
      const { groups } = own();
      expect(await groups.findInvite(group.id)).toBeNull();
      const [first, second] = ["FIRST", "SECOND"].map((code) => ({ groupId: group.id, code, expiresAt: minutesLater(60) }));
      await groups.setInvite(first!);
      expect(await groups.findByCode("FIRST")).toEqual(first);
      await groups.setInvite(second!);
      expect(await groups.findByCode("FIRST")).toBeNull();
      expect(await groups.findInvite(group.id)).toEqual(second);
      await groups.removeInvite(group.id);
      expect(await groups.findByCode("SECOND")).toBeNull();
    });

    it("lose a link that is over, and keep one that still works", async () => {
      const { groups } = own();
      const other = aGroup({ name: "Football" });
      await groups.add(other, [{ userId: tisha!.id, role: "owner", joinedAt: noon }]);
      await groups.setInvite({ groupId: group.id, code: "OVER", expiresAt: minutesLater(60) });
      await groups.setInvite({ groupId: other.id, code: "WORKS", expiresAt: minutesLater(61) });
      expect(await groups.removeOverInvites(minutesLater(60))).toBe(1);
      expect([await groups.findByCode("OVER"), (await groups.findByCode("WORKS"))?.groupId]).toEqual([null, other.id]);
    });

    it("own projects and to-dos, which members see next to their own ones", async () => {
      const { projects, todos } = own();
      const [shared, mine] = [aProject(group, { name: "Cup", sharedBy: rafi!.id, deadline: "2027-02-01" }), aProject(tisha!, { name: "Cupboard", deadline: "2027-02-02" })];
      await projects.add([shared, mine]);
      const given = aTodo(group, { title: "Buy a ball", projectId: shared.id, assigneeId: tisha!.id, addedBy: rafi!.id, dueDay: "2027-01-12" });
      const open = aTodo(group, { title: "Buy a net", projectId: shared.id, dueDay: "2027-01-12", completedAt: noon, completedBy: rafi!.id });
      await todos.add([given, open]);

      const [named] = await projects.list([group.id]);
      expect(named).toMatchObject({ ...shared, group: { id: group.id, name: "Weekend Team" }, sharer: { id: rafi!.id, name: "Rafi" }, todoCount: 2, doneCount: 1 });
      expect(await projects.find(tisha!.id, mine.id)).toMatchObject({ group: null, sharer: null });
      const names = (rows: { name: string }[]) => rows.map(({ name }) => name).sort();
      expect(names(await projects.list([tisha!.id, group.id]))).toEqual(["Cup", "Cupboard"]);
      expect(names(await projects.list([tisha!.id]))).toEqual(["Cupboard"]);
      expect(names(await projects.search([tisha!.id, group.id], "cup", 9))).toEqual(["Cup", "Cupboard"]);
      expect(names(await projects.listOfDays([tisha!.id, group.id], "2027-02-01", "2027-02-02"))).toEqual(["Cup", "Cupboard"]);
      expect(names(await projects.listSharedBy(rafi!.id, group.id))).toEqual(["Cup"]);
      expect(await projects.listSharedBy(tisha!.id, group.id)).toEqual([]);

      expect(await todos.find(group.id, given.id)).toMatchObject({ group: { name: "Weekend Team" }, assignee: { id: tisha!.id, name: "Tisha" }, completer: null });
      expect(await todos.find(group.id, open.id)).toMatchObject({ assignee: null, completer: { name: "Rafi" } });
      expect(await todos.find(tisha!.id, given.id)).toBeNull();
      const titles = (rows: { title: string }[]) => rows.map(({ title }) => title).sort();
      expect(titles(await todos.listCurrent(tisha!.id, noon))).toEqual(["Buy a ball"]);
      expect(titles(await todos.listOfDays(tisha!.id, "2027-01-10", "2027-01-15"))).toEqual(["Buy a ball"]);
      expect(await todos.listCurrent(rafi!.id, noon)).toEqual([]);
      expect(titles(await todos.search([tisha!.id, group.id], "buy", 9))).toEqual(["Buy a ball", "Buy a net"]);
      expect(await todos.search([tisha!.id], "buy", 9)).toEqual([]);
      // The limits of a person count only what belongs to this person.
      expect(await todos.count(tisha!.id)).toEqual({ all: 0, open: 0 });
      expect(await todos.count(group.id)).toEqual({ all: 2, open: 1 });
    });

    it("take a project with its to-dos over, and give it back. The phones on both sides notice it", async () => {
      const { projects, todos, sync } = own();
      const project = aProject(rafi!);
      const todo = aTodo(rafi!, { projectId: project.id });
      await projects.add([project]);
      await todos.add([todo]);
      const all = async (owner: { id: string }, from: number) => ({ from, to: (await sync.state(owner.id)).version, after: "", limit: 100 });
      const news = async (owner: { id: string }, from: number) => {
        const changed = await all(owner, from);
        const rows = [...(await projects.listChanged(owner.id, changed)), ...(await todos.listChanged(owner.id, changed))];
        return { here: rows.map(({ id }) => id), gone: (await sync.listDeletions(owner.id, changed)).map(({ kind, key }) => `${kind} ${key}`) };
      };
      const move = async (from: { id: string }, to: { id: string }) => {
        const before = [(await sync.state(from.id)).version, (await sync.state(to.id)).version] as const;
        expect(
          await current().change(group.id, async (inside) => {
            await inside.sync.takeTurn(rafi!.id);
            return inside.projects.move(from.id, project.id, to.id, to === group ? rafi!.id : null);
          }),
        ).toBe(true);
        expect(await news(from, before[0])).toEqual({ here: [], gone: [`projects ${project.id}`, `todos ${todo.id}`] });
        expect(await news(to, before[1])).toEqual({ here: [project.id, todo.id], gone: [] });
      };
      expect(await projects.move(tisha!.id, project.id, group.id, tisha!.id)).toBe(false);
      await move(rafi!, group);
      expect(await projects.find(rafi!.id, project.id)).toBeNull();
      expect(await projects.findIn([rafi!.id, group.id], project.id)).toMatchObject({ sharedBy: rafi!.id, group: { id: group.id } });
      expect(await projects.findIn([tisha!.id], project.id)).toBeNull();
      expect(await todos.findIn([tisha!.id, group.id], todo.id)).toMatchObject({ addedBy: rafi!.id });
      expect(await todos.findIn([tisha!.id], todo.id)).toBeNull();
      await todos.change(group.id, todo.id, { assigneeId: tisha!.id, completedBy: tisha!.id });
      await move(group, rafi!);
      expect(await todos.find(rafi!.id, todo.id)).toMatchObject({ projectId: project.id, addedBy: null, assigneeId: null, completedBy: null });
      expect(await projects.find(rafi!.id, project.id)).toMatchObject({ sharedBy: null });
    });

    it("part the to-dos of a row that repeats, when only one of them goes to another owner", async () => {
      const { projects, todos } = own();
      const repeat = { every: "day", until: null } as const;
      const inProject = async (from: { id: string }, to: { id: string }, isNextInside: boolean) => {
        const project = aProject(from);
        await projects.add([project]);
        const place = (isInside: boolean) => ({ projectId: isInside ? project.id : null, repeat, dueDay: "2027-01-10" });
        const first = aTodo(from, { ...place(!isNextInside), completedAt: noon });
        const next = aTodo(from, { ...place(isNextInside), followsId: first.id });
        const both = aTodo(from, { ...place(true), completedAt: noon });
        const after = aTodo(from, { ...place(true), followsId: both.id });
        await todos.add([first, both]);
        await todos.add([next, after]);
        await projects.move(from.id, project.id, to.id, null);
        const now = async ({ id }: { id: string }) => (await todos.findIn([from.id, to.id], id))!;
        expect([(await now(first)).repeat, (await now(next)).followsId, (await now(next)).repeat]).toEqual([null, null, repeat]);
        expect([(await now(both)).repeat, (await now(after)).followsId]).toEqual([repeat, both.id]);
      };
      for (const isNextInside of [true, false]) {
        await inProject(rafi!, group, isNextInside);
        await inProject(group, rafi!, isNextInside);
      }
    });

    it("are gone with everything they own, and nothing of their members is", async () => {
      const { groups, projects, todos, sync } = own();
      const [shared, mine] = [aProject(group), aProject(tisha!)];
      await projects.add([shared, mine]);
      await todos.add([aTodo(group, { projectId: shared.id }), aTodo(tisha!)]);
      await groups.setInvite({ groupId: group.id, code: "CODE", expiresAt: minutesLater(60) });
      await groups.remove(group.id);
      expect(await groups.find(group.id)).toBeNull();
      expect(await groups.findByCode("CODE")).toBeNull();
      expect(await groups.listMembers([group.id])).toEqual([]);
      expect(await projects.list([tisha!.id, group.id])).toHaveLength(1);
      expect(await todos.count(tisha!.id)).toMatchObject({ all: 1 });
      expect(await todos.count(group.id)).toMatchObject({ all: 0 });
      expect((await sync.state(group.id)).version).toBe(0);
    });

    it("still know the names of people who have left, where they stand at something", async () => {
      const { groups, projects, todos } = own();
      const project = aProject(group, { sharedBy: rafi!.id });
      await projects.add([project, aProject(tisha!)]);
      await todos.add([aTodo(group, { projectId: project.id, completedBy: rafi!.id, completedAt: noon }), aTodo(group, { projectId: project.id, completedBy: tisha!.id, completedAt: noon })]);
      expect(await groups.listOthers([group.id])).toEqual([]);
      await groups.removeMember(group.id, rafi!.id);
      expect(await groups.listOthers([group.id])).toEqual([{ groupId: group.id, id: rafi!.id, name: "Rafi" }]);
      expect(await groups.listOthers([])).toEqual([]);
    });

    it("keep what somebody has shared and added, also when this person deletes the account", async () => {
      const { users, projects, todos, groups } = own();
      const project = aProject(group, { sharedBy: rafi!.id });
      await projects.add([project]);
      const todo = aTodo(group, { projectId: project.id, addedBy: rafi!.id, assigneeId: rafi!.id, completedBy: rafi!.id, completedAt: noon });
      await todos.add([todo]);
      await users.remove(rafi!.id);
      expect(await projects.find(group.id, project.id)).toMatchObject({ sharedBy: null, sharer: null });
      expect(await todos.find(group.id, todo.id)).toMatchObject({ addedBy: null, assigneeId: null, completedBy: null, completedAt: noon });
      expect(await groups.listOthers([group.id])).toEqual([]);
      expect(await rolesIn(group)).toEqual(["Tisha owner"]);
      expect(await groups.listOwn(rafi!.id)).toEqual([]);
    });

    it("of a demo visit go with it, and the sample people stay", async () => {
      const { users, visits, groups, projects } = own();
      const visit = aVisit(minutesLater(60));
      await visits.create(visit);
      const [nadia, guest, sample] = [aVisitor(visit), aGuest(visit), aSamplePerson()];
      for (const person of [nadia, guest]) await users.create(person);
      await users.addSamplePeople([sample]);
      await users.addSamplePeople([{ ...sample, name: "Another name" }]);
      const demo = aGroup({ visitId: visit.id, isSample: true });
      await groups.add(demo, [nadia, guest, sample].map(({ id }, place) => ({ userId: id, role: place === 0 ? "owner" : "member", joinedAt: minutesLater(place) })));
      await projects.add([aProject(demo)]);
      expect(await groups.listOfVisit(visit.id)).toEqual([demo]);
      expect((await groups.listMembers([demo.id])).map(({ kind }) => kind)).toEqual(["demo", "guest", "sample"]);
      await users.create(aGuest(visit));
      await groups.removeMember(demo.id, guest.id);
      expect([await users.countGuests(visit.id), await users.countGuests(randomUUID())]).toEqual([2, 0]);

      await visits.remove(visit.id);
      expect(await groups.find(demo.id)).toBeNull();
      expect(await users.find(guest.id)).toBeNull();
      expect(await projects.list([demo.id])).toEqual([]);
      expect(await users.find(sample.id)).toEqual(sample);
      expect(await groups.find(group.id)).not.toBeNull();
    });
  });
}
