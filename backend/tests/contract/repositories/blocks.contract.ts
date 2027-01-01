import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { StoredGroup } from "../../../src/ports/group-repository.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aMessage } from "../../helpers/messages.ts";
import { aGroup, aPerson, minutesLater, noon } from "../../helpers/people.ts";

export function describeBlocks(current: () => Database) {
  describe("blocks and reports", () => {
    const own = () => current().repositories;
    let [tisha, rafi, imran, stranger]: User[] = [];
    let group: StoredGroup;
    beforeEach(async () => {
      [tisha, rafi, imran, stranger] = ["Tisha", "Rafi", "Imran", "Stranger"].map((name) => aPerson({ name }));
      for (const person of [tisha!, rafi!, imran!, stranger!]) await own().users.create(person);
      group = aGroup();
      await own().groups.add(group, [tisha!, rafi!, imran!].map(({ id }, minute) => ({ userId: id, role: minute ? "member" : "owner", joinedAt: minutesLater(minute) })));
    });
    const write = async (author: User, text: string, more: object = {}) => {
      const message = aMessage(group.id, author.id, { text, ...more });
      await current().change(group.id, ({ messages }) => messages.add(message));
      return message.id;
    };
    const names = async (person: User) => (await own().blocks.list(person.id)).map(({ name }) => name);

    it("are kept for each person, with the name of today and the newest first", async () => {
      const { blocks, users } = own();
      await blocks.add(tisha!.id, rafi!.id, noon);
      await blocks.add(tisha!.id, imran!.id, minutesLater(1));
      await blocks.add(tisha!.id, rafi!.id, minutesLater(2));
      expect(await names(tisha!)).toEqual(["Imran", "Rafi"]);
      expect(await names(rafi!)).toEqual([]);
      await users.update(imran!.id, { name: "Imran Hossain" });
      await blocks.remove(tisha!.id, rafi!.id);
      await blocks.remove(rafi!.id, imran!.id);
      expect(await names(tisha!)).toEqual(["Imran Hossain"]);
    });

    it("go with either of the two accounts", async () => {
      await own().blocks.add(tisha!.id, rafi!.id, noon);
      await own().blocks.add(imran!.id, tisha!.id, noon);
      await own().users.remove(rafi!.id);
      expect(await names(tisha!)).toEqual([]);
      await own().users.remove(tisha!.id);
      expect(await names(imran!)).toEqual([]);
    });

    it("leave their messages out of what is new and what came last, only for the one who blocks", async () => {
      await write(rafi!, "one");
      await write(imran!, "two");
      await write(imran!, "three");
      await own().blocks.add(tisha!.id, imran!.id, noon);
      expect((await own().messages.listOwn(tisha!.id))[0]).toMatchObject({ unread: 1, last: { text: "one" }, number: 3, change: 3 });
      expect((await own().messages.listOwn(rafi!.id))[0]).toMatchObject({ unread: 2, last: { text: "three" } });
      await write(imran!, "", { kind: "notice", notice: "left" });
      expect((await own().messages.listOwn(tisha!.id))[0]).toMatchObject({ unread: 1, last: { kind: "notice" } });
      await own().blocks.remove(tisha!.id, imran!.id);
      expect((await own().messages.listOwn(tisha!.id))[0]).toMatchObject({ unread: 3, last: { kind: "notice" } });
    });

    it("know whom somebody has met: who is in a group of theirs, or has written there", async () => {
      const { blocks, groups } = own();
      const hasMet = (one: User, other: User) => blocks.hasMet(one.id, other.id);
      expect(await hasMet(tisha!, rafi!)).toBe(true);
      expect(await hasMet(tisha!, stranger!)).toBe(false);
      expect(await hasMet(stranger!, tisha!)).toBe(false);
      await write(rafi!, "Goodbye");
      await groups.removeMember(group.id, rafi!.id);
      expect(await hasMet(tisha!, rafi!)).toBe(true);
      expect(await hasMet(rafi!, tisha!)).toBe(false);
      await groups.removeMember(group.id, imran!.id);
      expect(await hasMet(tisha!, imran!)).toBe(false);
      expect(await blocks.hasMet(tisha!.id, randomUUID())).toBe(false);
    });

    it("count one report of a message by one person", async () => {
      const { blocks } = own();
      const id = await write(imran!, "Bad");
      expect(await blocks.addReport(tisha!.id, id, noon)).toBe(true);
      expect(await blocks.addReport(tisha!.id, id, noon)).toBe(false);
      expect(await blocks.addReport(rafi!.id, id, noon)).toBe(true);
      await blocks.takeBackReport(tisha!.id, id);
      expect(await blocks.addReport(tisha!.id, id, noon)).toBe(true);
      // It does not hold back the group or the account.
      await own().users.remove(tisha!.id);
      await own().groups.remove(group.id);
      expect(await own().groups.find(group.id)).toBeNull();
    });

    it("lock an account, and open it again", async () => {
      const { users } = own();
      expect(await users.isLocked(rafi!.id)).toBe(false);
      expect(await users.setLocked(rafi!.id, noon)).toBe(true);
      expect(await users.isLocked(rafi!.id)).toBe(true);
      expect(await users.isLocked(tisha!.id)).toBe(false);
      await users.setLocked(rafi!.id, null);
      expect(await users.isLocked(rafi!.id)).toBe(false);
      expect(await users.setLocked(randomUUID(), noon)).toBe(false);
    });
  });
}
