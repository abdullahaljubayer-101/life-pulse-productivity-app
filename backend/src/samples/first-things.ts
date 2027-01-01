import { randomUUID } from "node:crypto";
import { categoryKinds, firstCategories, type Samples } from "@life-pulse/shared";
import type { StoredCategory } from "../ports/category-repository.ts";
import type { Repositories } from "../ports/database.ts";
import type { User } from "../ports/user-repository.ts";
import { sampleData } from "./sample-data.ts";
import { addSampleGroups } from "./sample-groups.ts";
import { sampleHabits } from "./sample-habits.ts";
import { sampleMoney } from "./sample-money.ts";

type Own = Pick<Repositories, "users" | "categories" | "projects" | "todos" | "habits" | "money" | "groups" | "messages">;

/** Everybody starts with these, in the same step that makes the person. So nobody ever sees an empty app. */
export async function addFirstThings(own: Own, owner: User): Promise<void> {
  const categories = categoryKinds.flatMap((kind) =>
    firstCategories[kind].map((name): StoredCategory => ({ id: randomUUID(), ownerId: owner.id, kind, name, createdAt: owner.createdAt, fieldTimes: {} })),
  );
  await own.categories.add(categories);
  await addSamples(own, owner, owner.createdAt, { todos: true, habits: true, money: true, groups: true });
}

export type SampleParts = Record<"todos" | "habits" | "money" | "groups", boolean>;
/** The parts of the app that have no sample any more, or never had one. */
export const missingParts = ({ todos, projects, habits, entries, groups }: Samples): SampleParts => ({
  todos: todos + projects === 0,
  habits: habits === 0,
  money: entries === 0,
  groups: groups === 0,
});

export async function addSamples(own: Own, owner: User, now: Date, parts: SampleParts): Promise<void> {
  const { categories, projects, todos, habits, money } = own;
  const allCategories = await categories.list(owner.id);
  if (parts.todos) {
    const samples = sampleData(owner, allCategories, now);
    await projects.add(samples.projects);
    await todos.add(samples.todos);
  }
  if (parts.groups) await addSampleGroups(own, owner, now);
  if (parts.habits) await habits.add(sampleHabits(owner, now));
  if (parts.money) {
    const samples = sampleMoney(owner, allCategories, now);
    await money.add(samples.entries);
    // The budget that somebody has set stays as it is.
    const hasBudget = (await money.listBudgets(owner.id)).some(({ currency }) => currency === owner.currency);
    if (!hasBudget) await money.setBudget(samples.budget);
  }
}
