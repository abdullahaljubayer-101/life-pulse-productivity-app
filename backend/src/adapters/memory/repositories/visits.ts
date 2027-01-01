import type { VisitRepository } from "../../../ports/visit-repository.ts";
import { removeGroup, removeUser, type RunStep, type Store } from "../store.ts";

export function createMemoryVisitRepository(run: RunStep): VisitRepository {
  return {
    create: (visit) =>
      run(({ visits }) => {
        visits.set(visit.id, { ...visit });
      }),

    find: (id) => run(({ visits }) => structuredClone(visits.get(id) ?? null)),

    countOpen: (now) =>
      run(({ visits }) => {
        const ends = [...visits.values()].map(({ endsAt }) => endsAt).filter((endsAt) => endsAt > now);
        const firstEnd = ends.length > 0 ? new Date(Math.min(...ends.map(Number))) : null;
        return { count: ends.length, firstEnd };
      }),

    remove: (id) => run((store) => removeVisit(store, id)),

    removeEnded: (now, limit) =>
      run((store) => {
        const ended = [...store.visits.values()].filter(({ endsAt }) => endsAt <= now);
        ended.sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime());
        const chosen = ended.slice(0, limit);
        for (const { id } of chosen) removeVisit(store, id);
        return chosen.length;
      }),
  };
}

function removeVisit(store: Store, id: string): void {
  store.visits.delete(id);
  for (const group of [...store.groups.values()]) if (group.visitId === id) removeGroup(store, group.id);
  for (const user of [...store.users.values()]) if (user.visitId === id) removeUser(store, user.id);
}
