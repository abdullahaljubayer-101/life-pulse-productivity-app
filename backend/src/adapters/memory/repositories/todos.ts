import type { StoredTodo, TodoRepository, TodoWithNames } from "../../../ports/todo-repository.ts";
import { addNew, changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryTodoRepository(run: RunStep): TodoRepository {
  const list = (store: Store, ownerId: string, isWanted: (todo: StoredTodo) => boolean = () => true) =>
    [...store.todos.values()].filter((todo) => todo.ownerId === ownerId && isWanted(todo)).map((todo) => withNames(store, todo));
  const find = (ownerId: string, id: string) => run((store) => list(store, ownerId, (todo) => todo.id === id)[0] ?? null);

  return {
    add: (added) => run(({ todos }) => addNew(todos, added)),

    find,
    findToChange: find,
    findFollower: (ownerId, id) => run((store) => list(store, ownerId, ({ followsId }) => followsId === id)[0] ?? null),

    listAll: (ownerId) => run((store) => list(store, ownerId)),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "todos", ownerId, changed)),
    listCurrent: (ownerId, finishedSince) =>
      run((store) => list(store, ownerId, ({ completedAt }) => completedAt === null || completedAt >= finishedSince)),
    listOfProject: (ownerId, projectId) => run((store) => list(store, ownerId, (todo) => todo.projectId === projectId)),
    listOfDays: (ownerId, from, to) =>
      run((store) =>
        list(store, ownerId, ({ dueDay, repeat, completedAt }) => {
          if (dueDay === null || dueDay > to) return false;
          return dueDay >= from || (repeat !== null && completedAt === null);
        }),
      ),
    search: (ownerId, text, limit) =>
      run((store) =>
        list(store, ownerId, ({ title, notes, steps }) =>
          [title, notes, ...steps.map((step) => step.title)].some((one) => one.toLowerCase().includes(text.toLowerCase())),
        )
          .sort((a, b) => Number(a.completedAt !== null) - Number(b.completedAt !== null) || b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit),
      ),
    count: (ownerId) =>
      run((store) => {
        const todos = list(store, ownerId);
        return { all: todos.length, open: todos.filter(({ completedAt }) => completedAt === null).length };
      }),

    change: (ownerId, id, change) =>
      run(({ todos }) => {
        const todo = todos.get(id);
        if (todo?.ownerId !== ownerId) return false;
        todos.set(id, structuredClone({ ...todo, ...change }));
        return true;
      }),

    remove: (ownerId, id) => run((store) => removeAll(store, list(store, ownerId, (todo) => todo.id === id)) > 0),
    removeOfProject: (ownerId, projectId, until) =>
      run((store) => {
        removeAll(store, list(store, ownerId, (todo) => todo.projectId === projectId && todo.createdAt <= until));
      }),

    countSamples: (ownerId) =>
      run((store) => {
        const samples = list(store, ownerId, ({ isSample }) => isSample);
        return { all: samples.length, changed: samples.filter(({ changedAt }) => changedAt !== null).length };
      }),
    removeSamples: (ownerId) =>
      run((store) => {
        removeAll(store, list(store, ownerId, ({ isSample }) => isSample));
      }),
  };
}

function withNames(store: Store, todo: StoredTodo): TodoWithNames {
  const project = store.projects.get(todo.projectId ?? "");
  const category = store.categories.get(todo.categoryId ?? "");
  return structuredClone({
    ...todo,
    project: project ? { id: project.id, name: project.name } : null,
    category: category ? { id: category.id, name: category.name } : null,
  });
}

function removeAll({ todos }: Store, removed: StoredTodo[]): number {
  for (const { id } of removed) {
    todos.delete(id);
    for (const todo of todos.values()) if (todo.followsId === id) todo.followsId = null;
  }
  return removed.length;
}
