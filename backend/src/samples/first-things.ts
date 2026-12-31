import { randomUUID } from "node:crypto";
import { categoryKinds, firstCategories } from "@life-pulse/shared";
import type { StoredCategory } from "../ports/category-repository.ts";
import type { Repositories } from "../ports/database.ts";
import type { User } from "../ports/user-repository.ts";
import { sampleData } from "./sample-data.ts";

type Own = Pick<Repositories, "categories" | "projects" | "todos">;

/** Everybody starts with these, in the same step that makes the person. So nobody ever sees an empty app. */
export async function addFirstThings(own: Own, owner: User): Promise<void> {
  const categories = categoryKinds.flatMap((kind) =>
    firstCategories[kind].map((name): StoredCategory => ({ id: randomUUID(), ownerId: owner.id, kind, name, createdAt: owner.createdAt })),
  );
  await own.categories.add(categories);
  await addSamples(own, owner, owner.createdAt);
}

export async function addSamples({ categories, projects, todos }: Own, owner: User, now: Date): Promise<void> {
  const samples = sampleData(owner, await categories.list(owner.id), now);
  await projects.add(samples.projects);
  await todos.add(samples.todos);
}
