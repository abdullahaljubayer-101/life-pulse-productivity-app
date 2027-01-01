import type { ProjectRepository, ProjectWithCounts, StoredProject } from "../../../ports/project-repository.ts";
import { addNew, changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryProjectRepository(run: RunStep): ProjectRepository {
  const list = (store: Store, ownerId: string, isWanted: (project: StoredProject) => boolean = () => true) =>
    [...store.projects.values()].filter((project) => project.ownerId === ownerId && isWanted(project)).map((project) => withCounts(store, project));

  return {
    add: (added) => run(({ projects }) => addNew(projects, added)),

    find: (ownerId, id) => run((store) => list(store, ownerId, (project) => project.id === id)[0] ?? null),
    list: (ownerId) => run((store) => list(store, ownerId)),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "projects", ownerId, changed)),
    listOfDays: (ownerId, from, to) =>
      run((store) => list(store, ownerId, ({ deadline }) => deadline !== null && deadline >= from && deadline <= to)),
    search: (ownerId, text, limit) =>
      run((store) =>
        list(store, ownerId, ({ name }) => name.toLowerCase().includes(text.toLowerCase()))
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
  return { ...project, todoCount: todos.length, doneCount: todos.filter(({ completedAt }) => completedAt !== null).length };
}

function removeProject(store: Store, id: string): void {
  for (const todo of store.todos.values()) if (todo.projectId === id) todo.projectId = null;
  store.projects.delete(id);
}
