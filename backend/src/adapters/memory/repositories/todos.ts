import type { StoredTodo, TodoRepository, TodoWithNames } from "../../../ports/todo-repository.ts";
import { addNew, changedRows, type RunStep, type Store } from "../store.ts";
import { named } from "./projects.ts";

export function createMemoryTodoRepository(run: RunStep): TodoRepository {
  const choose = (store: Store, isWanted: (todo: StoredTodo) => boolean) => [...store.todos.values()].filter(isWanted).map((todo) => withNames(store, todo));
  const list = (store: Store, ownerId: string, isWanted: (todo: StoredTodo) => boolean = () => true) =>
    choose(store, (todo) => todo.ownerId === ownerId && isWanted(todo));
  /** Also the ones of a group that this person should do. */
  const listFor = (store: Store, personId: string, isWanted: (todo: StoredTodo) => boolean) =>
    choose(store, (todo) => (todo.ownerId === personId || todo.assigneeId === personId) && isWanted(todo));
  const find = (ownerId: string, id: string) => run((store) => list(store, ownerId, (todo) => todo.id === id)[0] ?? null);

  return {
    add: (added) => run(({ todos }) => addNew(todos, added)),

    find,
    findIn: (ownerIds, id) => run((store) => choose(store, (todo) => todo.id === id && ownerIds.includes(todo.ownerId))[0] ?? null),
    findToChange: find,
    findFollower: (ownerId, id) => run((store) => list(store, ownerId, ({ followsId }) => followsId === id)[0] ?? null),

    listAll: (ownerId) => run((store) => list(store, ownerId)),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "todos", ownerId, changed)),
    listCurrent: (personId, finishedSince) =>
      run((store) => listFor(store, personId, ({ completedAt }) => completedAt === null || completedAt >= finishedSince)),
    listOfProject: (ownerId, projectId) => run((store) => list(store, ownerId, (todo) => todo.projectId === projectId)),
    listOfDays: (personId, from, to) =>
      run((store) =>
        listFor(store, personId, ({ dueDay, repeat, completedAt }) => {
          if (dueDay === null || dueDay > to) return false;
          return dueDay >= from || (repeat !== null && completedAt === null);
        }),
      ),
    search: (ownerIds, text, limit) =>
      run((store) =>
        choose(store, ({ ownerId, title, notes, steps }) =>
          ownerIds.includes(ownerId) && [title, notes, ...steps.map((step) => step.title)].some((one) => one.toLowerCase().includes(text.toLowerCase())),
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
  return structuredClone({
    ...todo,
    project: named(store.projects.get(todo.projectId ?? "")),
    category: named(store.categories.get(todo.categoryId ?? "")),
    group: named(store.groups.get(todo.ownerId)),
    assignee: named(store.users.get(todo.assigneeId ?? "")),
    completer: named(store.users.get(todo.completedBy ?? "")),
  });
}

function removeAll({ todos }: Store, removed: StoredTodo[]): number {
  for (const { id } of removed) {
    todos.delete(id);
    for (const todo of todos.values()) if (todo.followsId === id) todo.followsId = null;
  }
  return removed.length;
}
