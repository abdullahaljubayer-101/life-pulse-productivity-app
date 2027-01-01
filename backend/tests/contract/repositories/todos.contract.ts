import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aPerson, minutesLater, noon } from "../../helpers/people.ts";
import { aCategory, aProject, aStep, aTodo } from "../../helpers/todos.ts";

const today = "2027-01-10";

const withoutGroup = { group: null, assignee: null, completer: null };

export function describeTodos(database: () => Database) {
  const repositories = () => database().repositories;
  const addPerson = async (): Promise<User> => {
    const user = aPerson();
    await repositories().users.create(user);
    return user;
  };
  const titles = (todos: { title: string }[]) => todos.map(({ title }) => title).sort();

  describe("categories", () => {
    it("have a name only once for each person, also in other letters", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { categories } = repositories();
      const [home, work] = [aCategory(tisha, "Home"), aCategory(tisha, "Work")];
      await categories.add([home, work, aCategory(rafi, "Home")]);
      await categories.add([aCategory(tisha, "home"), aCategory(tisha, "Study")]);
      expect((await categories.list(tisha.id)).map(({ name }) => name).sort()).toEqual(["Home", "Study", "Work"]);

      expect(await categories.rename(tisha.id, work.id, "HOME", {})).toBe(false);
      expect(await categories.rename(tisha.id, home.id, "HOME", {})).toBe(true);
      expect(await categories.find(tisha.id, home.id)).toEqual({ ...home, name: "HOME" });
    });

    it("can have the same name for to-dos, spending and income", async () => {
      const tisha = await addPerson();
      const { categories } = repositories();
      const gifts = [aCategory(tisha, "Gifts"), aCategory(tisha, "Gifts", "spending"), aCategory(tisha, "gifts", "income")];
      const other = aCategory(tisha, "Other", "spending");
      await categories.add([...gifts, other]);
      await categories.add([aCategory(tisha, "GIFTS", "income")]);
      const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
      expect((await categories.list(tisha.id)).sort(byId)).toEqual([...gifts, other].sort(byId));
      expect(await categories.rename(tisha.id, other.id, "gifts", {})).toBe(false);
      expect(await categories.rename(tisha.id, gifts[0]!.id, "Other", {})).toBe(true);
    });

    it("belong to one person", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { categories } = repositories();
      const home = aCategory(tisha, "Home");
      await categories.add([home]);
      expect(await categories.find(rafi.id, home.id)).toBeNull();
      await categories.rename(rafi.id, home.id, "Mine", {});
      expect(await categories.remove(rafi.id, home.id)).toBe(false);
      expect(await categories.list(tisha.id)).toEqual([home]);
    });

    it("leave their to-dos when they go", async () => {
      const tisha = await addPerson();
      const { categories, todos } = repositories();
      const home = aCategory(tisha, "Home");
      const todo = aTodo(tisha, { categoryId: home.id });
      await categories.add([home]);
      await todos.add([todo]);
      expect((await todos.find(tisha.id, todo.id))?.category).toEqual({ id: home.id, name: "Home" });
      expect(await categories.remove(tisha.id, home.id)).toBe(true);
      expect(await todos.find(tisha.id, todo.id)).toMatchObject({ categoryId: null, category: null });
    });
  });

  describe("projects", () => {
    it("count their to-dos", async () => {
      const tisha = await addPerson();
      const { projects, todos } = repositories();
      const trip = aProject(tisha, { deadline: "2027-01-12" });
      await projects.add([trip]);
      expect(await projects.find(tisha.id, trip.id)).toEqual({ ...trip, todoCount: 0, doneCount: 0, group: null, sharer: null });
      await todos.add([aTodo(tisha, { projectId: trip.id }), aTodo(tisha, { projectId: trip.id, completedAt: noon }), aTodo(tisha)]);
      expect(await projects.list([tisha.id])).toEqual([{ ...trip, todoCount: 2, doneCount: 1, group: null, sharer: null }]);
    });

    it("are changed and removed only by their owner", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { projects } = repositories();
      const trip = aProject(tisha);
      await projects.add([trip]);
      const change = { name: "Long trip", deadline: "2028-02-29", finishedAt: noon, changedAt: noon };
      expect(await projects.change(rafi.id, trip.id, change)).toBe(false);
      expect(await projects.remove(rafi.id, trip.id)).toBe(false);
      expect(await projects.find(rafi.id, trip.id)).toBeNull();
      expect(await projects.find(tisha.id, trip.id)).toMatchObject(trip);

      expect(await projects.change(tisha.id, trip.id, change)).toBe(true);
      expect(await projects.find(tisha.id, trip.id)).toMatchObject({ ...trip, ...change });
      await projects.change(tisha.id, trip.id, { deadline: null, changedAt: noon });
      expect(await projects.find(tisha.id, trip.id)).toMatchObject({ name: "Long trip", deadline: null });
    });

    it("leave their to-dos when they go, or take them with them", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { projects, todos } = repositories();
      const [trip, move] = [aProject(tisha), aProject(tisha)];
      await projects.add([trip, move]);
      await todos.add([aTodo(tisha, { title: "pack", projectId: trip.id }), aTodo(tisha, { title: "paint", projectId: move.id })]);
      expect(await projects.remove(tisha.id, trip.id)).toBe(true);
      expect(await todos.listOfProject(tisha.id, trip.id)).toEqual([]);

      await todos.removeOfProject(rafi.id, move.id, noon);
      expect(titles(await todos.listAll(tisha.id))).toEqual(["pack", "paint"]);
      await todos.removeOfProject(tisha.id, move.id, noon);
      expect(titles(await todos.listAll(tisha.id))).toEqual(["pack"]);
    });

    it("are found by their deadline and by their name", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { projects } = repositories();
      const [trip, garden] = [aProject(tisha, { name: "Trip", deadline: today }), aProject(tisha, { name: "Garden", createdAt: minutesLater(1) })];
      await projects.add([trip, garden, aProject(rafi, { name: "Trip of Rafi", deadline: today })]);
      const names = (found: { name: string }[]) => found.map(({ name }) => name);
      expect(names(await projects.listOfDays([tisha.id], today, today))).toEqual(["Trip"]);
      expect(names(await projects.listOfDays([tisha.id], "2027-01-11", "2027-02-01"))).toEqual([]);
      expect(names(await projects.search([tisha.id], "TRI", 20))).toEqual(["Trip"]);
      expect(names(await projects.search([tisha.id], "r", 1))).toEqual(["Garden"]);
    });
  });

  describe("to-dos", () => {
    it("come back with everything, and days and times stay as they are", async () => {
      const tisha = await addPerson();
      const { projects, categories, todos } = repositories();
      const [trip, home, first] = [aProject(tisha), aCategory(tisha, "Home"), aTodo(tisha)];
      await projects.add([trip]);
      await categories.add([home]);
      const full = aTodo(tisha, {
        projectId: trip.id, categoryId: home.id, title: "Pay the rent", notes: "In cash\nand on time", dueDay: "2028-02-29", dueTime: "00:05",
        priority: "high", repeat: { every: "month", date: 31, until: "2028-12-31" }, reminderMinutes: 1440, completedAt: noon, isSample: true,
        changedAt: minutesLater(1), followsId: first.id, steps: [aStep("one", true), aStep("two"), aStep("three")],
      });
      await todos.add([first, full]);
      expect(await todos.find(tisha.id, first.id)).toEqual({ ...first, project: null, category: null, ...withoutGroup });
      expect(await todos.find(tisha.id, full.id)).toEqual({
        ...full, project: { id: trip.id, name: trip.name }, category: { id: home.id, name: "Home" }, ...withoutGroup,
      });
      expect((await todos.findFollower(tisha.id, first.id))?.id).toBe(full.id);
      expect(await todos.findFollower(tisha.id, full.id)).toBeNull();
      expect(await todos.count(tisha.id)).toEqual({ all: 2, open: 1 });
    });

    it("are changed one part at a time", async () => {
      const tisha = await addPerson();
      const { todos } = repositories();
      const todo = aTodo(tisha, { dueDay: today, repeat: { every: "day", until: null }, steps: [aStep("one"), aStep("two")] });
      await todos.add([todo]);
      expect(await todos.change(tisha.id, todo.id, { title: "New" })).toBe(true);
      expect(await todos.find(tisha.id, todo.id)).toMatchObject({ ...todo, title: "New" });

      const steps = [{ ...todo.steps[1]!, isDone: true }, aStep("new")];
      await todos.change(tisha.id, todo.id, { steps });
      await todos.change(tisha.id, todo.id, { repeat: null, dueDay: null });
      expect(await todos.find(tisha.id, todo.id)).toMatchObject({ title: "New", steps, repeat: null, dueDay: null });
    });

    it("belong to one person", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { todos } = repositories();
      const todo = aTodo(tisha, { dueDay: today, title: "secret", steps: [aStep("one")] });
      const next = aTodo(tisha, { followsId: todo.id });
      await todos.add([todo, next]);
      expect(await todos.find(rafi.id, todo.id)).toBeNull();
      expect(await database().transaction((own) => own.todos.findToChange(rafi.id, todo.id))).toBeNull();
      expect(await todos.findFollower(rafi.id, todo.id)).toBeNull();
      expect(await todos.change(rafi.id, todo.id, { title: "stolen", steps: [] })).toBe(false);
      expect(await todos.remove(rafi.id, todo.id)).toBe(false);
      expect([
        await todos.listAll(rafi.id), await todos.listCurrent(rafi.id, noon), await todos.listOfDays(rafi.id, today, today),
        await todos.search([rafi.id], "secret", 20),
      ]).toEqual([[], [], [], []]);
      expect(await todos.find(tisha.id, todo.id)).toMatchObject(todo);
    });

    it("are listed when they are open, or were finished since a moment", async () => {
      const tisha = await addPerson();
      const { todos } = repositories();
      await todos.add([
        aTodo(tisha, { title: "open" }), aTodo(tisha, { title: "done now", completedAt: noon }),
        aTodo(tisha, { title: "done before", completedAt: minutesLater(-1) }),
      ]);
      expect(titles(await todos.listCurrent(tisha.id, noon))).toEqual(["done now", "open"]);
    });

    it("are listed for days, with those that come again", async () => {
      const tisha = await addPerson();
      const { todos } = repositories();
      const repeat = { every: "day", until: null } as const;
      await todos.add([
        aTodo(tisha, { title: "first day", dueDay: "2027-01-01" }), aTodo(tisha, { title: "last day", dueDay: "2027-01-31" }),
        aTodo(tisha, { title: "before", dueDay: "2026-12-31" }), aTodo(tisha, { title: "after", dueDay: "2027-02-01", repeat }),
        aTodo(tisha, { title: "comes again", dueDay: "2026-12-01", repeat }),
        aTodo(tisha, { title: "is finished", dueDay: "2026-12-01", repeat, completedAt: noon }), aTodo(tisha, { title: "no day" }),
      ]);
      expect(titles(await todos.listOfDays(tisha.id, "2027-01-01", "2027-01-31"))).toEqual(["comes again", "first day", "last day"]);
    });

    it("are found by any of their texts, and signs are only letters", async () => {
      const tisha = await addPerson();
      const { todos } = repositories();
      await todos.add([
        aTodo(tisha, { title: "Save 100% of it", completedAt: noon, createdAt: minutesLater(3) }), aTodo(tisha, { title: "Nothing", notes: "is SAVED here" }),
        aTodo(tisha, { title: "Steps", steps: [aStep("save_it"), aStep("save it")], createdAt: minutesLater(1) }), aTodo(tisha, { title: "Other" }),
      ]);
      const search = async (text: string, limit = 20) => (await todos.search([tisha.id], text, limit)).map(({ title }) => title);
      expect(await search("save")).toEqual(["Steps", "Nothing", "Save 100% of it"]);
      expect(await search("save", 1)).toEqual(["Steps"]);
      expect(await search("%")).toEqual(["Save 100% of it"]);
      expect(await search("e_i")).toEqual(["Steps"]);
      expect(await search("\\")).toEqual([]);
    });

    it("wait for each other when they are changed at the same moment", async () => {
      const tisha = await addPerson();
      const todo = aTodo(tisha, { steps: [aStep("one"), aStep("two"), aStep("three")] });
      await repositories().todos.add([todo]);
      await Promise.all(
        todo.steps.map(({ id }) =>
          database().transaction(async ({ todos }) => {
            const { steps } = (await todos.findToChange(tisha.id, todo.id))!;
            await todos.change(tisha.id, todo.id, { steps: steps.map((step) => (step.id === id ? { ...step, isDone: true } : step)) });
          }),
        ),
      );
      expect((await repositories().todos.find(tisha.id, todo.id))?.steps.map(({ isDone }) => isDone)).toEqual([true, true, true]);
    });

    it("leave the ones that came after them", async () => {
      const tisha = await addPerson();
      const { todos } = repositories();
      const first = aTodo(tisha);
      const second = aTodo(tisha, { followsId: first.id });
      await todos.add([first, second]);
      expect(await todos.remove(tisha.id, first.id)).toBe(true);
      expect(await todos.find(tisha.id, second.id)).toMatchObject({ followsId: null });
    });
  });

  describe("samples", () => {
    it("are counted and removed, and everything else stays", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { projects, todos } = repositories();
      const [trip, own] = [aProject(tisha, { isSample: true, changedAt: noon }), aProject(tisha, { name: "own" })];
      await projects.add([trip, own, aProject(rafi, { isSample: true })]);
      await todos.add([
        aTodo(tisha, { isSample: true, projectId: trip.id }), aTodo(tisha, { isSample: true, changedAt: noon }),
        aTodo(tisha, { title: "own", projectId: trip.id }), aTodo(rafi, { isSample: true }),
      ]);
      expect([await todos.countSamples(tisha.id), await projects.countSamples(tisha.id)]).toEqual([{ all: 2, changed: 1 }, { all: 1, changed: 1 }]);

      await todos.removeSamples(tisha.id);
      await projects.removeSamples(tisha.id);
      expect(await todos.listAll(tisha.id)).toMatchObject([{ title: "own", projectId: null }]);
      expect(await projects.list([tisha.id])).toMatchObject([{ name: "own" }]);
      expect(await todos.countSamples(rafi.id)).toEqual({ all: 1, changed: 0 });
    });
  });

  it("everything of a person goes with the person", async () => {
    const [tisha, rafi] = [await addPerson(), await addPerson()];
    const { users, categories, projects, todos } = repositories();
    for (const person of [tisha, rafi]) {
      const [home, trip] = [aCategory(person, "Home"), aProject(person)];
      await categories.add([home]);
      await projects.add([trip]);
      await todos.add([aTodo(person, { categoryId: home.id, projectId: trip.id, steps: [aStep("one")] })]);
    }
    await users.remove(tisha.id);
    const left = async ({ id }: User) => [await categories.list(id), await projects.list([id]), await todos.listAll(id)].map(({ length }) => length);
    expect([await left(tisha), await left(rafi)]).toEqual([[0, 0, 0], [1, 1, 1]]);
  });
}

