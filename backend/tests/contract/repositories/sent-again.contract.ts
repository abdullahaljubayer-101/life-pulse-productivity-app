import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aHabitDay, aStoredHabit } from "../../helpers/habits.ts";
import { aStoredEntry } from "../../helpers/money.ts";
import { aPerson } from "../../helpers/people.ts";
import { aCategory, aProject, aStep, aTodo } from "../../helpers/todos.ts";

export function describeSentAgain(database: () => Database) {
  const addPeople = async (): Promise<[User, User]> => {
    const people: [User, User] = [aPerson(), aPerson()];
    for (const user of people) await database().repositories.users.create(user);
    return people;
  };

  describe("an id that is there already", () => {
    it("keeps the to-do with its steps, for its owner and for everybody else", async () => {
      const [tisha, rafi] = await addPeople();
      const { todos } = database().repositories;
      const todo = aTodo(tisha, { steps: [aStep("Books")] });
      expect(await todos.add([todo])).toBe(true);
      expect(await todos.add([{ ...todo, title: "other", steps: [aStep("Plates")] }])).toBe(false);
      expect(await todos.add([aTodo(rafi, { id: todo.id, title: "of Rafi", steps: [aStep("Cups")] })])).toBe(false);
      expect(await todos.find(tisha.id, todo.id)).toMatchObject(todo);
      expect(await todos.find(rafi.id, todo.id)).toBeNull();
    });

    it("keeps the project, the money entry and the category", async () => {
      const [tisha, rafi] = await addPeople();
      const { projects, money, categories } = database().repositories;
      const [project, entry, category] = [aProject(tisha), aStoredEntry(tisha, { note: "Lunch" }), aCategory(tisha, "Garden")];
      expect(await projects.add([project])).toBe(true);
      expect(await money.add([entry])).toBe(true);
      await categories.add([category]);

      for (const user of [tisha, rafi]) {
        expect(await projects.add([{ ...project, ownerId: user.id, name: "other" }])).toBe(false);
        expect(await money.add([{ ...entry, ownerId: user.id, amount: 1 }])).toBe(false);
        await categories.add([{ ...category, ownerId: user.id, name: "other" }]);
      }
      expect(await projects.find(tisha.id, project.id)).toMatchObject(project);
      expect(await money.find(tisha.id, entry.id)).toMatchObject(entry);
      expect(await categories.find(tisha.id, category.id)).toEqual(category);
      expect([await projects.list([rafi.id]), await money.listAll(rafi.id), await categories.list(rafi.id)]).toEqual([[], [], []]);
    });

    it("keeps the habit with its days", async () => {
      const [tisha, rafi] = await addPeople();
      const { habits } = database().repositories;
      const habit = aStoredHabit(tisha, { days: [aHabitDay("2027-01-09")] });
      expect(await habits.add([habit])).toBe(true);
      expect(await habits.add([{ ...habit, name: "other", days: [aHabitDay("2027-01-08")] }])).toBe(false);
      expect(await habits.add([{ ...habit, ownerId: rafi.id }])).toBe(false);
      const kept = await habits.find(tisha.id, habit.id, "2027-01-01");
      expect(kept?.name).toBe("Read");
      expect(kept?.days.map(({ day }) => day)).toEqual(["2027-01-09"]);
      expect(await habits.count(rafi.id)).toBe(0);
    });

    it("lets the new ones in that come with it", async () => {
      const [tisha] = await addPeople();
      const { todos } = database().repositories;
      const [old, fresh] = [aTodo(tisha), aTodo(tisha, { steps: [aStep("Books")] })];
      await todos.add([old]);
      expect(await todos.add([old, fresh])).toBe(false);
      expect(await todos.find(tisha.id, fresh.id)).toMatchObject(fresh);
    });
  });
}
