import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { NewStoredMessage, StoredMessage } from "../../../src/ports/message-repository.ts";
import type { StoredGroup } from "../../../src/ports/group-repository.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aMessage } from "../../helpers/messages.ts";
import { aGroup, aPerson, minutesLater, noon } from "../../helpers/people.ts";
import { aProject, aTodo } from "../../helpers/todos.ts";

export function describeMessages(current: () => Database) {
  describe("messages", () => {
    const own = () => current().repositories;
    let tisha: User;
    let rafi: User;
    let group: StoredGroup;
    let other: StoredGroup;
    beforeEach(async () => {
      [tisha, rafi] = [aPerson({ name: "Tisha" }), aPerson({ name: "Rafi" })];
      for (const person of [tisha, rafi]) await own().users.create(person);
      [group, other] = [aGroup(), aGroup({ name: "Football" })];
      for (const one of [group, other]) {
        await own().groups.add(one, [
          { userId: tisha.id, role: "owner", joinedAt: one === group ? noon : minutesLater(5) },
          { userId: rafi.id, role: "member", joinedAt: minutesLater(1) },
        ]);
      }
    });
    const write = async (author: User, text: string, more: Partial<NewStoredMessage> = {}) => {
      const message = aMessage(group.id, author.id, { text, ...more });
      expect(await current().change(message.groupId, ({ messages }) => messages.add(message))).toBe(true);
      return message.id;
    };
    const find = async (id: string) => (await own().messages.find(group.id, id))!;
    const short = (messages: StoredMessage[]) => messages.map(({ number, change, text }) => `${number} ${change} ${text}`);

    it("get their numbers in each group from 1, and come back with their author", async () => {
      const first = await write(tisha, "one");
      await write(rafi, "in the other group", { groupId: other.id });
      await write(rafi, "two");
      expect(await find(first)).toEqual({
        id: first, groupId: group.id, number: 1, change: 1, kind: "text", text: "one", notice: null, person: null, photo: null, todo: null, replyTo: null, reactions: [],
        author: { id: tisha.id, name: "Tisha", kind: "real" }, createdAt: noon, editedAt: null, deletedAt: null,
      });
      expect(short(await own().messages.listBefore(group.id, null, 10))).toEqual(["1 1 one", "2 2 two"]);
      expect(await own().messages.stateOf(group.id)).toEqual({ number: 2, change: 2, firstNumber: 1 });
      expect(await own().messages.stateOf(other.id)).toEqual({ number: 1, change: 1, firstNumber: 1 });
      expect(await own().messages.find(other.id, first)).toBeNull();
    });

    it("are there once, also with an id from another group", async () => {
      const message = aMessage(group.id, tisha.id);
      for (const [groupId, isNew] of [[group.id, true], [group.id, false], [other.id, false]] as const) {
        expect(await current().change(groupId, ({ messages }) => messages.add({ ...message, groupId }))).toBe(isNew);
      }
      expect(await own().messages.stateOf(group.id)).toEqual({ number: 1, change: 1, firstNumber: 1 });
      expect(await own().messages.stateOf(other.id)).toEqual({ number: 0, change: 0, firstNumber: 1 });
    });

    it("can arrive together, and still have no gap and no number twice", async () => {
      await Promise.all(Array.from({ length: 12 }, (_, place) => write(place % 2 ? tisha : rafi, `m${place}`)));
      const all = await own().messages.listBefore(group.id, null, 50);
      expect(all.map(({ number }) => number)).toEqual(Array.from({ length: 12 }, (_, place) => place + 1));
      expect(all.map(({ change }) => change)).toEqual(all.map(({ number }) => number));
    });

    it("are read in parts to the past, and by what has changed since", async () => {
      const ids: string[] = [];
      for (const text of ["a", "b", "c", "d", "e"]) ids.push(await write(tisha, text));
      const { messages } = own();
      expect(short(await messages.listBefore(group.id, null, 2))).toEqual(["4 4 d", "5 5 e"]);
      expect(short(await messages.listBefore(group.id, 4, 2))).toEqual(["2 2 b", "3 3 c"]);
      expect(short(await messages.listBefore(group.id, 1, 2))).toEqual([]);
      await current().change(group.id, async (now) => now.messages.edit(group.id, ids[1]!, "B", minutesLater(1)));
      expect(short(await messages.listSince(group.id, 4, 10))).toEqual(["5 5 e", "2 6 B"]);
      expect(short(await messages.listSince(group.id, 4, 1))).toEqual(["5 5 e"]);
      expect(await messages.listSince(group.id, 6, 10)).toEqual([]);
      expect(await find(ids[1]!)).toMatchObject({ editedAt: minutesLater(1), createdAt: noon });
    });

    it("show the start of the message that they answer, as it is now", async () => {
      const first = await write(rafi, "Who has a tent?");
      const answer = await write(tisha, "Me", { replyToId: first });
      expect((await find(answer)).replyTo).toEqual({ id: first, author: { id: rafi.id, name: "Rafi" }, text: "Who has a tent?", hasPhoto: false, isDeleted: false });
      await current().change(group.id, (now) => now.messages.edit(group.id, first, "Who has two tents?", noon));
      expect(short(await own().messages.listSince(group.id, 2, 10))).toEqual(["1 3 Who has two tents?", "2 4 Me"]);
      await current().change(group.id, (now) => now.messages.empty(group.id, [first], noon));
      expect(short(await own().messages.listSince(group.id, 4, 10))).toEqual(["1 5 ", "2 6 Me"]);
      expect((await find(answer)).replyTo).toMatchObject({ text: "", isDeleted: true });
    });

    it("lose everything when they are deleted, and keep their place", async () => {
      const photo = { id: randomUUID(), ownerId: group.id, storageKey: "photos/1", type: "image/jpeg", size: 10, width: 4, height: 3, createdAt: noon };
      await own().files.announce(photo.storageKey, minutesLater(60));
      await own().files.add(photo);
      const id = await write(tisha, "Look", { fileId: photo.id });
      expect((await find(id)).photo).toEqual({ id: photo.id, width: 4, height: 3 });
      await current().change(group.id, (now) => now.messages.react(group.id, id, rafi.id, "👍", true));
      for (let round = 0; round < 2; round++) await current().change(group.id, (now) => now.messages.empty(group.id, [id], minutesLater(3)));
      expect(await find(id)).toMatchObject({ number: 1, change: 3, text: "", photo: null, reactions: [], deletedAt: minutesLater(3) });
      expect(await own().files.find(group.id, photo.id)).toBeNull();
      expect(await own().files.listToRemove(minutesLater(60), 10)).toEqual(["photos/1"]);
    });

    it("have each reaction of a person once, and only a real change counts", async () => {
      const id = await write(tisha, "Done!");
      const react = (person: User, emoji: "👍" | "🎉", isOn: boolean) => current().change(group.id, (now) => now.messages.react(group.id, id, person.id, emoji, isOn));
      expect([await react(rafi, "👍", true), await react(rafi, "👍", true), await react(rafi, "🎉", true), await react(tisha, "👍", false)]).toEqual([true, false, true, false]);
      expect(await find(id)).toMatchObject({ change: 3, reactions: expect.arrayContaining([{ emoji: "👍", userId: rafi.id }, { emoji: "🎉", userId: rafi.id }]) as unknown });
      expect(await react(rafi, "👍", false)).toBe(true);
      expect((await find(id)).reactions).toEqual([{ emoji: "🎉", userId: rafi.id }]);
    });

    it("show a to-do of the group as it is now, and nothing of one that is not in the group", async () => {
      const { projects, todos, messages } = own();
      const project = aProject(group);
      await projects.add([project]);
      const todo = aTodo(group, { projectId: project.id, title: "Tickets", assigneeId: rafi.id });
      const privateOne = aTodo(tisha, { title: "Secret" });
      await todos.add([todo, privateOne]);
      const card = await write(tisha, "", { kind: "todo", todoId: todo.id });
      const wrong = await write(tisha, "", { kind: "todo", todoId: privateOne.id });
      expect((await find(card)).todo).toEqual({ id: todo.id, title: "Tickets", completedAt: null, assignee: { id: rafi.id, name: "Rafi" } });
      expect((await find(wrong)).todo).toBeNull();
      expect(await current().change(group.id, (now) => now.messages.touchCards(group.id, { todoId: todo.id }))).toBe(true);
      expect(await current().change(group.id, (now) => now.messages.touchCards(group.id, { projectId: project.id }))).toBe(true);
      expect(await current().change(group.id, (now) => now.messages.touchCards(group.id, { todoId: randomUUID() }))).toBe(false);
      expect((await messages.listSince(group.id, 2, 10)).map(({ id, change }) => [id, change])).toEqual([[card, 4]]);
      expect(await current().change(group.id, (now) => now.messages.touchCards(group.id, { assigneeId: rafi.id }))).toBe(true);
      expect(await current().change(group.id, (now) => now.messages.touchCards(group.id, { assigneeId: tisha.id }))).toBe(false);
      await todos.remove(group.id, todo.id);
      expect((await find(card)).todo).toBeNull();
    });

    it("are new for everybody but their author, until they are read", async () => {
      await write(tisha, "one");
      const two = await write(tisha, "two");
      await write(rafi, "three");
      await write(rafi, "", { kind: "notice", notice: "joined" });
      const ofRafi = async () => (await own().messages.listOwn(rafi.id)).find(({ groupId }) => groupId === group.id)!;
      expect(await ofRafi()).toMatchObject({ unread: 2, readNumber: 0, number: 4, change: 4, firstNumber: 1, last: { number: 4 } });
      await current().change(group.id, (now) => now.messages.empty(group.id, [two], noon));
      expect((await ofRafi()).unread).toBe(1);
      const { messages } = own();
      expect([await messages.setRead(group.id, rafi.id, 1), await messages.setRead(group.id, rafi.id, 1), await messages.setRead(group.id, rafi.id, 0)]).toEqual([true, false, false]);
      expect(await ofRafi()).toMatchObject({ unread: 0, readNumber: 1 });
      expect(await messages.listReads(group.id)).toEqual([{ userId: tisha.id, number: 0 }, { userId: rafi.id, number: 1 }]);
      expect((await messages.listOwn(tisha.id)).map(({ groupId, last }) => [groupId, last?.number])).toEqual([[group.id, 4], [other.id, undefined]]);
      expect(await messages.listOwn(randomUUID())).toEqual([]);
    });

    it("from before are not new for somebody who joins", async () => {
      await write(tisha, "one");
      const imran = aPerson({ name: "Imran" });
      await own().users.create(imran);
      await own().groups.addMember({ groupId: group.id, userId: imran.id, role: "member", joinedAt: minutesLater(9) });
      await write(tisha, "two");
      expect(await own().messages.listOwn(imran.id)).toMatchObject([{ unread: 1, readNumber: 1 }]);
    });

    it("forget a person in one group, and everything that changes with it is new", async () => {
      const [first, answer, liked, notice, other1] = [await write(rafi, "a"), randomUUID(), await write(tisha, "c"), randomUUID(), await write(tisha, "e")];
      await write(tisha, "b", { id: answer, replyToId: first });
      await write(tisha, "", { id: notice, kind: "notice", notice: "removed", personId: rafi.id });
      const inOther = await write(rafi, "d", { groupId: other.id });
      await current().change(group.id, (now) => now.messages.react(group.id, liked, rafi.id, "👍", true));
      await current().change(group.id, (now) => now.messages.react(group.id, liked, tisha.id, "😂", true));
      const groups = [group.id, other.id].sort();
      expect((await own().messages.listGroupsWith(rafi.id)).sort()).toEqual(groups);
      const { change } = await own().messages.stateOf(group.id);

      await current().change(group.id, (now) => now.messages.forgetPerson(group.id, rafi.id, noon));
      expect(await own().messages.listGroupsWith(rafi.id)).toEqual([other.id]);
      const changed = await own().messages.listSince(group.id, change, 10);
      expect(changed.map(({ id }) => id).sort()).toEqual([first, answer, liked, notice].sort());
      expect(new Set(changed.map((one) => one.change)).size).toBe(4);
      expect(await find(first)).toMatchObject({ author: null, text: "", deletedAt: noon });
      expect(await find(answer)).toMatchObject({ author: { id: tisha.id }, replyTo: { author: null, text: "", isDeleted: true } });
      expect((await find(liked)).reactions).toEqual([{ emoji: "😂", userId: tisha.id }]);
      expect(await find(notice)).toMatchObject({ author: { id: tisha.id }, person: null });
      expect(await find(other1)).toMatchObject({ text: "e" });
      expect(await own().messages.find(other.id, inOther)).toMatchObject({ text: "d", author: { id: rafi.id } });
    });

    it("make room: only the newest ones of a group stay, and words stay without their old photo", async () => {
      const withPhoto = async (author: User, text: string) => {
        const id = randomUUID();
        const file = { id, ownerId: group.id, storageKey: `groups/${id}`, type: "image/webp", size: 10, width: 4, height: 3, createdAt: noon };
        await own().files.add(file);
        return [await write(author, text, { fileId: file.id }), file] as const;
      };
      const [gone, goneFile] = await withPhoto(rafi, "gone");
      const second = await write(tisha, "gone too");
      const answer = await write(tisha, "I answer", { replyToId: gone });
      const [words, wordsFile] = await withPhoto(rafi, "with words");
      const [silent, silentFile] = await withPhoto(rafi, "");
      const toSilent = await write(tisha, "Nice", { replyToId: silent });
      const [newest] = await withPhoto(tisha, "");
      await current().change(group.id, (now) => now.messages.react(group.id, second, rafi.id, "👍", true));
      await write(rafi, "elsewhere", { groupId: other.id });
      const { change } = await own().messages.stateOf(group.id);

      expect(await own().messages.listFull({ messages: 7, photos: 4 })).toEqual([]);
      for (const most of [{ messages: 6, photos: 9 }, { messages: 9, photos: 3 }]) expect(await own().messages.listFull(most)).toEqual([group.id]);
      expect(await current().change(group.id, (now) => now.messages.trim(group.id, { messages: 5, photos: 1 }))).toBe(4);

      expect((await own().messages.listBefore(group.id, null, 50)).map(({ number, text, photo }) => [number, text, photo !== null])).toEqual([
        [3, "I answer", false], [4, "with words", false], [5, "", false], [6, "Nice", false], [7, "", true],
      ]);
      expect([(await find(answer)).replyTo, (await find(toSilent)).replyTo]).toEqual([null, null]);
      expect(await own().messages.stateOf(group.id)).toMatchObject({ number: 7, firstNumber: 3 });
      // The apps hear of every message that looks different now.
      expect((await own().messages.listSince(group.id, change, 50)).map(({ id }) => id).sort()).toEqual([answer, words, silent, toSilent].sort());
      expect((await own().files.listToRemove(minutesLater(60), 10)).sort()).toEqual([goneFile, wordsFile, silentFile].map(({ storageKey }) => storageKey).sort());
      expect((await find(newest)).photo).not.toBeNull();
      expect(await current().change(group.id, (now) => now.messages.trim(group.id, { messages: 5, photos: 1 }))).toBe(0);
      expect(await own().messages.find(other.id, (await own().messages.listBefore(other.id, null, 1))[0]!.id)).toMatchObject({ text: "elsewhere" });
    });

    it("can be listed for one person, without notices and deleted ones", async () => {
      const first = await write(tisha, "one");
      await write(rafi, "two");
      const deleted = await write(tisha, "three");
      await write(tisha, "", { kind: "notice", notice: "made" });
      await write(tisha, "elsewhere", { groupId: other.id });
      await write(tisha, "four");
      await current().change(group.id, (now) => now.messages.empty(group.id, [deleted], noon));
      expect((await own().messages.listOfAuthor(group.id, tisha.id)).map(({ id, text }) => [id === first, text])).toEqual([[true, "one"], [false, "four"]]);
    });

    it("go with their group", async () => {
      const id = await write(tisha, "one");
      await write(tisha, "two", { replyToId: id });
      await own().groups.remove(group.id);
      expect(await own().messages.find(group.id, id)).toBeNull();
      expect(await own().messages.listGroupsWith(tisha.id)).toEqual([]);
    });
  });
}
