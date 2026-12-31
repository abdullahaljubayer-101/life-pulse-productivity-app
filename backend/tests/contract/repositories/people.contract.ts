import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import { aPerson, aSession, noon } from "../../helpers/people.ts";

export function describePeople(database: () => Database) {
  describe("people", () => {
    const users = () => database().repositories.users;

    it("are found by their id and by their login, with everything", async () => {
      const tisha = aPerson({ theme: "dark", currency: "EUR", timeZone: "Europe/Dublin" });
      expect(await users().create(tisha)).toBe(true);
      expect(await users().find(tisha.id)).toEqual(tisha);
      expect(await users().findBySubject(tisha.authSubject!)).toEqual(tisha);
      expect(await users().find(randomUUID())).toBeNull();
      expect(await users().findBySubject(randomUUID())).toBeNull();
    });

    it("exist once for each login, also when two sign-ins arrive together", async () => {
      const first = aPerson();
      const second = aPerson({ authSubject: first.authSubject, name: "Somebody else" });
      expect((await Promise.all([users().create(first), users().create(second)])).sort()).toEqual([false, true]);
    });

    it("change only what is named, and only for this person", async () => {
      const [tisha, rafi] = [aPerson(), aPerson({ name: "Rafi" })];
      await users().create(tisha);
      await users().create(rafi);
      const changed = { ...tisha, name: "Tisha K", theme: "light" };
      expect(await users().update(tisha.id, { name: "Tisha K", theme: "light" })).toEqual(changed);
      expect(await users().update(tisha.id, {})).toEqual(changed);
      expect(await users().update(randomUUID(), { theme: "light" })).toBeNull();
      expect(await users().find(tisha.id)).toEqual(changed);
      expect(await users().find(rafi.id)).toEqual(rafi);
    });

    it("leave with their sessions and files, and nobody else notices", async () => {
      const { sessions, files } = database().repositories;
      const [tisha, rafi] = [aPerson(), aPerson({ name: "Rafi" })];
      for (const user of [tisha, rafi]) {
        await users().create(user);
        await sessions.create(aSession(user, { tokenHash: tokenOf(user.name) }));
        await files.add(aPhotoOf(user.id));
      }
      await users().remove(tisha.id);

      expect(await users().find(tisha.id)).toBeNull();
      expect(await sessions.find(tokenOf("Tisha"), noon)).toBeNull();
      expect(await files.listToRemove(new Date("2100-01-01"), 10)).toEqual([`photos/${tisha.id}`]);
      expect(await sessions.find(tokenOf("Rafi"), noon)).not.toBeNull();
      expect(await files.totalSize()).toBe(100);
    });
  });
}

const tokenOf = (name: string) => name.toLowerCase().padEnd(64, "0");

export const aPhotoOf = (ownerId: string, id = randomUUID()) => ({
  id,
  ownerId,
  storageKey: `photos/${ownerId}`,
  type: "image/webp",
  size: 100,
  width: 512,
  height: 512,
  createdAt: noon,
});
