import type { ProjectRepository, ProjectWithCounts, StoredProject } from "../../../ports/project-repository.ts";
import type { Named } from "../../../ports/todo-repository.ts";
import { addNew, changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryProjectRepository(run: RunStep): ProjectRepository {
  const listOf = (store: Store, ownerIds: string[], isWanted: (project: StoredProject) => boolean = () => true) =>
    [...store.projects.values()].filter((project) => ownerIds.includes(project.ownerId) && isWanted(project)).map((project) => withCounts(store, project));
  const list = (store: Store, ownerId: string, isWanted?: (project: StoredProject) => boolean) => listOf(store, [ownerId], isWanted);

  return {
    add: (added) => run(({ projects }) => addNew(projects, added)),

    find: (ownerId, id) => run((store) => list(store, ownerId, (project) => project.id === id)[0] ?? null),
    findIn: (ownerIds, id) => run((store) => listOf(store, ownerIds, (project) => project.id === id)[0] ?? null),
    list: (ownerIds) => run((store) => listOf(store, ownerIds)),
    listSharedBy: (userId, groupId) => run((store) => list(store, groupId, ({ sharedBy }) => sharedBy === userId)),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "projects", ownerId, changed)),
    listOfDays: (ownerIds, from, to) =>
      run((store) => listOf(store, ownerIds, ({ deadline }) => deadline !== null && deadline >= from && deadline <= to)),
    search: (ownerIds, text, limit) =>
      run((store) =>
        listOf(store, ownerIds, ({ name }) => name.toLowerCase().includes(text.toLowerCase()))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit),
      ),

    change: (ownerId, id, change) =>
      run(({ projects }) => {
        const project = projects.get(id);
        if (project?.ownerId !== ownerId) return false;
        projects.set(id, { ...project, ...change });
        return true;
      }),

    move: (ownerId, id, newOwnerId, sharedBy) =>
      run(({ projects, todos }) => {
        const project = projects.get(id);
        if (project?.ownerId !== ownerId) return false;
        projects.set(id, { ...project, ownerId: newOwnerId, sharedBy });
        const inNewPlace = { ownerId: newOwnerId, addedBy: sharedBy, assigneeId: null, completedBy: null, categoryId: null };
        for (const todo of todos.values()) if (todo.projectId === id) Object.assign(todo, inNewPlace);
        for (const next of todos.values()) {
          const before = todos.get(next.followsId ?? "");
          if (!before || before.ownerId === next.ownerId) continue;
          before.repeat = null;
          next.followsId = null;
        }
        return true;
      }),
    remove: (ownerId, id) =>
      run((store) => {
        if (store.projects.get(id)?.ownerId !== ownerId) return false;
        removeProject(store, id);
        return true;
      }),

    countSamples: (ownerId) =>
      run((store) => {
        const samples = list(store, ownerId, ({ isSample }) => isSample);
        return { all: samples.length, changed: samples.filter(({ changedAt }) => changedAt !== null).length };
      }),
    removeSamples: (ownerId) =>
      run((store) => {
        for (const { id } of list(store, ownerId, ({ isSample }) => isSample)) removeProject(store, id);
      }),
  };
}

function withCounts(store: Store, project: StoredProject): ProjectWithCounts {
  const todos = [...store.todos.values()].filter(({ projectId }) => projectId === project.id);
  return { ...project, todoCount: todos.length, doneCount: todos.filter(({ completedAt }) => completedAt !== null).length, group: named(store.groups.get(project.ownerId)), sharer: named(store.users.get(project.sharedBy ?? "")) };
}

/** Only the two parts that everybody may see. */
export const named = (row: Named | undefined): Named | null => (row ? { id: row.id, name: row.name } : null);

function removeProject(store: Store, id: string): void {
  for (const todo of store.todos.values()) if (todo.projectId === id) todo.projectId = null;
  store.projects.delete(id);
}
