import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import { aPerson, aSession, aVisit, aVisitor, minutesLater, noon } from "../../helpers/people.ts";
import { aPhotoOf } from "./people.contract.ts";

export function describeVisits(database: () => Database) {
  describe("demo visits", () => {
    const visits = () => database().repositories.visits;

    it("are counted while they are open, with the end of the first one", async () => {
      expect(await visits().countOpen(noon)).toEqual({ count: 0, firstEnd: null });
      const [late, soon, over] = [aVisit(minutesLater(90)), aVisit(minutesLater(30)), aVisit(noon)];
      for (const visit of [late, soon, over]) await visits().create(visit);
      expect(await visits().find(soon.id)).toEqual(soon);
      expect(await visits().countOpen(noon)).toEqual({ count: 2, firstEnd: minutesLater(30) });
    });

    it("go with their person, sessions and files. Other visits and real people stay", async () => {
      const { users, sessions, files } = database().repositories;
      const [over, open] = [aVisit(minutesLater(-10)), aVisit(minutesLater(60))];
      const [visitor, otherVisitor, real] = [aVisitor(over), aVisitor(open), aPerson()];
      for (const visit of [over, open]) await visits().create(visit);
      for (const user of [visitor, otherVisitor, real]) {
        await users.create(user);
        await files.add(aPhotoOf(user.id));
      }
      const session = aSession(visitor);
      await sessions.create(session);

      expect(await visits().removeEnded(noon, 10)).toBe(1);
      expect(await visits().removeEnded(noon, 10)).toBe(0);
      expect(await visits().find(over.id)).toBeNull();
      expect(await users.find(visitor.id)).toBeNull();
      expect(await sessions.find(session.tokenHash, noon)).toBeNull();
      expect(await files.listToRemove(new Date("2100-01-01"), 10)).toEqual([`photos/${visitor.id}`]);
      expect(await users.find(otherVisitor.id)).toEqual(otherVisitor);
      expect(await users.find(real.id)).toEqual(real);

      await visits().remove(open.id);
      expect(await users.find(otherVisitor.id)).toBeNull();
      expect(await users.find(real.id)).toEqual(real);
    });

    it("are removed a few at a time, the oldest first", async () => {
      const old = [30, 10, 20].map((minutes) => aVisit(minutesLater(-minutes)));
      for (const visit of old) await visits().create(visit);
      expect(await visits().removeEnded(noon, 2)).toBe(2);
      expect(await visits().find(old[1]!.id)).not.toBeNull();
    });
  });
}
