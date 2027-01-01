import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { Changed } from "../../../src/ports/sync-repository.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aHabitDay, aStoredHabit } from "../../helpers/habits.ts";
import { aBudget, aStoredEntry } from "../../helpers/money.ts";
import { aPerson, minutesLater, noon } from "../../helpers/people.ts";
import { aCategory, aProject, aStep, aTodo } from "../../helpers/todos.ts";

const sortedIds = (rows: { id: string }[]) => rows.map(({ id }) => id).sort();

export function describeSync(current: () => Database) {
  describe("what is new for a phone", () => {
    let [tisha, rafi]: [User, User] = [aPerson(), aPerson()];
    beforeEach(async () => {
      [tisha, rafi] = [aPerson(), aPerson()];
      for (const person of [tisha, rafi]) await current().repositories.users.create(person);
    });
    const versionOf = async ({ id }: User) => (await current().repositories.sync.state(id)).version;
    const since = async (from: number, more: Partial<Changed> = {}): Promise<Changed> => ({ from, to: await versionOf(tisha), after: "", limit: 1000, ...more });

    /** Everything that has changed, as keys. */
    async function changedSince(from: number) {
      const { categories, projects, todos, habits, money, sync } = current().repositories;
      const changed = await since(from);
      const entries = {
        categories: sortedIds(await categories.listChanged(tisha.id, changed)),
        projects: sortedIds(await projects.listChanged(tisha.id, changed)),
        todos: sortedIds(await todos.listChanged(tisha.id, changed)),
        habits: sortedIds(await habits.listChanged(tisha.id, changed)),
        habitDays: (await habits.listChangedDays(tisha.id, changed)).map(({ habitId, day }) => `${habitId} ${day}`),
        entries: sortedIds(await money.listChanged(tisha.id, changed)),
        budgets: (await money.listChangedBudgets(tisha.id, changed)).map(({ currency, month }) => `${currency} ${month}`),
        deleted: (await sync.listDeletions(tisha.id, changed)).map(({ kind, key }) => `${kind} ${key}`),
      };
      return Object.fromEntries(Object.entries(entries).filter(([, keys]) => keys.length > 0));
    }

    async function addEverything() {
      const [category, project, habit, entry] = [aCategory(tisha, "Home"), aProject(tisha), aStoredHabit(tisha, { days: [aHabitDay("2027-01-09")] }), aStoredEntry(tisha)];
      const todo = aTodo(tisha, { categoryId: category.id, projectId: project.id, steps: [aStep("one"), aStep("two")] });
      await current().change(tisha.id, async ({ categories, projects, todos, habits, money }) => {
        await categories.add([category]);
        await projects.add([project]);
        await todos.add([todo]);
        await habits.add([habit]);
        await money.add([entry]);
        await money.setBudget(aBudget(tisha));
      });
      return { category, project, habit, entry, todo };
    }

    it("is every row of this person, as it is saved", async () => {
      expect(await versionOf(tisha)).toBe(0);
      const { category, project, habit, entry, todo } = await addEverything();
      const { categories, projects, todos, habits, money } = current().repositories;
      const changed = await since(0);
      const { days, ...habitOnly } = habit;
      expect(await categories.listChanged(tisha.id, changed)).toEqual([category]);
      expect(await projects.listChanged(tisha.id, changed)).toMatchObject([project]);
      expect(await todos.listChanged(tisha.id, changed)).toMatchObject([todo]);
      expect(await habits.listChanged(tisha.id, changed)).toEqual([habitOnly]);
      expect(await habits.listChangedDays(tisha.id, changed)).toEqual([{ ...days[0], habitId: habit.id }]);
      expect(await money.listChanged(tisha.id, changed)).toMatchObject([entry]);
      expect(await money.listChangedBudgets(tisha.id, changed)).toEqual([aBudget(tisha)]);

      expect(await versionOf(rafi)).toBe(0);
      for (const rows of [
        await categories.listChanged(rafi.id, changed),
        await projects.listChanged(rafi.id, changed),
        await todos.listChanged(rafi.id, changed),
        await habits.listChanged(rafi.id, changed),
        await habits.listChangedDays(rafi.id, changed),
        await money.listChanged(rafi.id, changed),
        await money.listChangedBudgets(rafi.id, changed),
      ]) {
        expect(rows).toEqual([]);
      }
    });

    it("is only what has changed since then", async () => {
      const { category, project, habit, entry, todo } = await addEverything();
      const { categories, projects, todos, habits, money } = current().repositories;
      const steps: [() => Promise<unknown>, Record<string, string[]>][] = [
        [() => categories.rename(tisha.id, category.id, "House", { name: "2027-01-10T12:00:00.000Z" }), { categories: [category.id] }],
        [() => projects.change(tisha.id, project.id, { name: "Long trip", changedAt: noon }), { projects: [project.id] }],
        [() => todos.change(tisha.id, todo.id, { steps: [aStep("three")] }), { todos: [todo.id] }],
        [() => habits.change(tisha.id, habit.id, { name: "Read more" }), { habits: [habit.id] }],
        [() => habits.saveDays(tisha.id, habit.id, [aHabitDay("2027-01-10")]), { habitDays: [`${habit.id} 2027-01-10`] }],
        [() => money.change(tisha.id, entry.id, { amount: 5, changedAt: noon }), { entries: [entry.id] }],
        [() => money.setBudget(aBudget(tisha, { amount: 7, changedAt: noon })), { budgets: ["BDT 2027-01"] }],
        [() => todos.add([aTodo(rafi)]), {}],
      ];
      for (const [step, expected] of steps) {
        const before = await versionOf(tisha);
        await step();
        expect(await changedSince(before)).toEqual(expected);
      }
    });

    it("has a mark for everything that is gone, and the rows that lost something with it", async () => {
      const { category, project, habit, entry, todo } = await addEverything();
      const { categories, projects, todos, habits } = current().repositories;
      const before = await versionOf(tisha);
      await projects.remove(tisha.id, project.id);
      await categories.remove(tisha.id, category.id);
      expect(await changedSince(before)).toEqual({ todos: [todo.id], deleted: [`categories ${category.id}`, `projects ${project.id}`] });

      const next = await versionOf(tisha);
      await habits.remove(tisha.id, habit.id);
      await todos.remove(tisha.id, todo.id);
      expect(await changedSince(next)).toEqual({ deleted: [`habits ${habit.id}`, `todos ${todo.id}`] });

      // One that comes back has no mark any more.
      const last = await versionOf(tisha);
      await todos.add([{ ...todo, categoryId: null, projectId: null }]);
      expect(await changedSince(last)).toEqual({ todos: [todo.id] });
      expect((await changedSince(0)).deleted).not.toContain(`todos ${todo.id}`);
      expect(await changedSince(last)).not.toHaveProperty("entries", [entry.id]);
    });

    it("has marks for samples too, also for their budget", async () => {
      const { money } = current().repositories;
      const entry = aStoredEntry(tisha, { isSample: true });
      await money.add([entry]);
      await money.setBudget(aBudget(tisha, { isSample: true }));
      const before = await versionOf(tisha);
      await money.removeSamples(tisha.id);
      expect(await changedSince(before)).toEqual({ deleted: ["budgets BDT 2027-01", `entries ${entry.id}`] });
    });

    it("comes in pages, and nothing of the next version gets in between", async () => {
      const { todos } = current().repositories;
      await todos.add(Array.from({ length: 7 }, () => aTodo(tisha)));
      const all = await since(0, { limit: 3 });
      const pages: string[][] = [];
      for (let after = ""; ; after = pages.at(-1)!.at(-1)!) {
        const page = (await todos.listChanged(tisha.id, { ...all, after })).map(({ id }) => id);
        if (page.length === 0) break;
        pages.push(page);
        await todos.add([aTodo(tisha)]);
      }
      expect(pages.map((page) => page.length)).toEqual([3, 3, 1]);
      expect(pages.flat()).toEqual([...pages.flat()].sort());
      await todos.remove(tisha.id, pages[0]![0]!);
      await todos.remove(tisha.id, pages[0]![1]!);
      const { sync } = current().repositories;
      const gone = await since(all.to, { limit: 1 });
      const [first] = await sync.listDeletions(tisha.id, gone);
      expect(first).toEqual({ kind: "todos", key: pages[0]![0] });
      expect(await sync.listDeletions(tisha.id, { ...gone, after: `todos ${first!.key}` })).toEqual([{ kind: "todos", key: pages[0]![1] }]);
    });

    it("is never missed when many changes come at the same moment", async () => {
      const seen = new Set<string>();
      let from = 0;
      const look = async () => {
        const changed = await since(from);
        for (const { id } of await current().repositories.todos.listChanged(tisha.id, changed)) seen.add(id);
        from = changed.to;
      };
      const added = Array.from({ length: 20 }, () => aTodo(tisha));
      await Promise.all(added.map(async (todo) => {
        await current().change(tisha.id, ({ todos }) => todos.add([todo]));
        await look();
      }));
      await look();
      expect([...seen].sort()).toEqual(sortedIds(added));
    });

    it("counts a change of a phone once, until it is forgotten", async () => {
      const { sync } = current().repositories;
      const [first, second] = [randomUUID(), randomUUID()];
      expect(await sync.remember(tisha.id, first, noon)).toBe(true);
      expect(await sync.remember(tisha.id, first, minutesLater(1))).toBe(false);
      expect(await sync.remember(rafi.id, first, noon)).toBe(true);
      expect(await sync.remember(tisha.id, second, minutesLater(5))).toBe(true);
      expect(await sync.forgetChanges(minutesLater(5))).toBe(2);
      expect(await sync.remember(tisha.id, first, minutesLater(6))).toBe(true);
      expect(await sync.remember(tisha.id, second, minutesLater(6))).toBe(false);

      // Nothing is remembered of a change that did not work.
      const third = randomUUID();
      const failing = current().change(tisha.id, async (own) => {
        await own.sync.remember(tisha.id, third, noon);
        throw new Error("stop here");
      });
      await expect(failing).rejects.toThrow("stop here");
      expect(await sync.remember(tisha.id, third, noon)).toBe(true);
    });

    it("forgets old marks, and knows until which version", async () => {
      const { sync, todos } = current().repositories;
      const todo = aTodo(tisha);
      await todos.add([todo]);
      await versionOf(tisha);
      await todos.remove(tisha.id, todo.id);
      const { version } = await sync.state(tisha.id);
      expect(await sync.forgetDeletions(new Date(Date.now() - 60_000))).toBe(0);
      expect(await sync.state(tisha.id)).toEqual({ version, prunedVersion: 0 });
      expect(await sync.forgetDeletions(new Date(Date.now() + 60_000))).toBe(1);
      expect(await sync.state(tisha.id)).toEqual({ version, prunedVersion: version });
      expect(await sync.listDeletions(tisha.id, await since(0))).toEqual([]);
    });
  });
}
