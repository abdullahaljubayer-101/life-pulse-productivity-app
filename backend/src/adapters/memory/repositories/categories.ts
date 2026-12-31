import type { CategoryRepository, StoredCategory } from "../../../ports/category-repository.ts";
import type { RunStep, Store } from "../store.ts";

export function createMemoryCategoryRepository(run: RunStep): CategoryRepository {
  const owned = (store: Store, ownerId: string, id: string): StoredCategory | null => {
    const category = store.categories.get(id);
    return category?.ownerId === ownerId ? category : null;
  };
  const isTaken = (store: Store, ownerId: string, name: string, exceptId?: string) =>
    [...store.categories.values()].some(
      (one) => one.ownerId === ownerId && one.id !== exceptId && one.name.toLowerCase() === name.toLowerCase(),
    );

  return {
    add: (categories) =>
      run((store) => {
        for (const category of categories) {
          if (!isTaken(store, category.ownerId, category.name)) store.categories.set(category.id, { ...category });
        }
      }),

    list: (ownerId) =>
      run(({ categories }) => structuredClone([...categories.values()].filter((category) => category.ownerId === ownerId))),

    find: (ownerId, id) => run((store) => structuredClone(owned(store, ownerId, id))),

    rename: (ownerId, id, name) =>
      run((store) => {
        if (isTaken(store, ownerId, name, id)) return false;
        const category = owned(store, ownerId, id);
        if (category) category.name = name;
        return true;
      }),

    remove: (ownerId, id) =>
      run((store) => {
        if (!owned(store, ownerId, id)) return false;
        for (const todo of store.todos.values()) if (todo.categoryId === id) todo.categoryId = null;
        return store.categories.delete(id);
      }),
  };
}
