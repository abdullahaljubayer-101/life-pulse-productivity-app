import type { CategoryRepository, StoredCategory } from "../../../ports/category-repository.ts";
import { changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryCategoryRepository(run: RunStep): CategoryRepository {
  const owned = (store: Store, ownerId: string, id: string): StoredCategory | null => {
    const category = store.categories.get(id);
    return category?.ownerId === ownerId ? category : null;
  };
  const isTaken = (store: Store, { id, ownerId, kind }: StoredCategory, name: string) =>
    [...store.categories.values()].some(
      (one) => one.ownerId === ownerId && one.kind === kind && one.id !== id && one.name.toLowerCase() === name.toLowerCase(),
    );

  return {
    add: (categories) =>
      run((store) => {
        for (const category of categories) {
          if (!store.categories.has(category.id) && !isTaken(store, category, category.name)) store.categories.set(category.id, { ...category });
        }
      }),

    list: (ownerId) =>
      run(({ categories }) => structuredClone([...categories.values()].filter((category) => category.ownerId === ownerId))),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "categories", ownerId, changed)),

    find: (ownerId, id) => run((store) => structuredClone(owned(store, ownerId, id))),

    rename: (ownerId, id, name, fieldTimes) =>
      run((store) => {
        const category = owned(store, ownerId, id);
        if (category && isTaken(store, category, name)) return false;
        if (category) store.categories.set(id, { ...category, name, fieldTimes });
        return true;
      }),

    remove: (ownerId, id) =>
      run((store) => {
        if (!owned(store, ownerId, id)) return false;
        for (const table of [store.todos, store.entries]) {
          for (const row of table.values()) if (row.categoryId === id) row.categoryId = null;
        }
        return store.categories.delete(id);
      }),
  };
}
