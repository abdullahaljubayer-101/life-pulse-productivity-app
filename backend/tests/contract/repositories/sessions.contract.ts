import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import { aPerson, aSession, minutesLater, noon } from "../../helpers/people.ts";

export function describeSessions(database: () => Database) {
  describe("sessions", () => {
    const sessions = () => database().repositories.sessions;
    const addPerson = async (name: string) => {
      const user = aPerson({ name });
      await database().repositories.users.create(user);
      return user;
    };
    const isOpen = async (tokenHash: string) => (await sessions().find(tokenHash, noon)) !== null;

    it("bring their person along, until they are over", async () => {
      const user = await addPerson("Tisha");
      const session = aSession(user, { client: "phone", createdAt: minutesLater(-5) });
      await sessions().create(session);
      expect(await sessions().find(session.tokenHash, minutesLater(59))).toEqual({ session, user });
      expect(await sessions().find(session.tokenHash, minutesLater(60))).toBeNull();
      expect(await sessions().find(aSession(user).tokenHash, noon)).toBeNull();
    });

    it("last longer when they are used", async () => {
      const session = aSession(await addPerson("Tisha"));
      await sessions().create(session);
      const times = { lastUsedAt: minutesLater(30), expiresAt: minutesLater(90) };
      await sessions().prolong(session.tokenHash, times);
      expect((await sessions().find(session.tokenHash, minutesLater(80)))?.session).toEqual({ ...session, ...times });
    });

    it("end one by one, all except one, or all, but only for this person", async () => {
      const [tisha, rafi] = [await addPerson("Tisha"), await addPerson("Rafi")];
      const own = [aSession(tisha), aSession(tisha), aSession(tisha)] as const;
      const other = aSession(rafi);
      for (const session of [...own, other]) await sessions().create(session);

      await sessions().remove(own[0].tokenHash);
      expect(await Promise.all(own.map((one) => isOpen(one.tokenHash)))).toEqual([false, true, true]);
      await sessions().removeAll(tisha.id, own[1].tokenHash);
      expect(await Promise.all(own.map((one) => isOpen(one.tokenHash)))).toEqual([false, true, false]);
      await sessions().removeAll(tisha.id);
      expect(await isOpen(own[1].tokenHash)).toBe(false);
      expect(await isOpen(other.tokenHash)).toBe(true);
    });

    it("keep the newest ones of a person", async () => {
      const [tisha, rafi] = [await addPerson("Tisha"), await addPerson("Rafi")];
      const own = [10, 30, 20].map((minutes) => aSession(tisha, { lastUsedAt: minutesLater(-minutes) }));
      const other = aSession(rafi, { lastUsedAt: minutesLater(-60) });
      for (const session of [...own, other]) await sessions().create(session);
      await sessions().keepNewest(tisha.id, 2);
      expect(await Promise.all([...own, other].map((one) => isOpen(one.tokenHash)))).toEqual([true, false, true, true]);
    });

    it("are cleaned up when they are over", async () => {
      const tisha = await addPerson("Tisha");
      const [over, open] = [aSession(tisha, { expiresAt: noon }), aSession(tisha)];
      await sessions().create(over);
      await sessions().create(open);
      expect(await sessions().removeExpired(noon)).toBe(1);
      expect(await sessions().removeExpired(noon)).toBe(0);
      expect(await isOpen(open.tokenHash)).toBe(true);
    });
  });
}
