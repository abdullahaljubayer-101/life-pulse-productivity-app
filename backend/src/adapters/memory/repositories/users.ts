import type { UserRepository } from "../../../ports/user-repository.ts";
import { removeUser, type RunStep } from "../store.ts";

export function createMemoryUserRepository(run: RunStep): UserRepository {
  const find = (id: string) => run(({ users }) => structuredClone(users.get(id) ?? null));

  return {
    create: (user) =>
      run(({ users }) => {
        const isKnown = [...users.values()].some(({ authSubject }) => authSubject !== null && authSubject === user.authSubject);
        if (isKnown) return false;
        users.set(user.id, { ...user });
        return true;
      }),

    addSamplePeople: (people) =>
      run(({ users }) => {
        for (const person of people) if (!users.has(person.id)) users.set(person.id, { ...person });
      }),

    find,
    findToChange: find,

    countGuests: (visitId) => run(({ users }) => [...users.values()].filter((user) => user.kind === "guest" && user.visitId === visitId).length),

    findBySubject: (authSubject) =>
      run(({ users }) => structuredClone([...users.values()].find((user) => user.authSubject === authSubject) ?? null)),

    update: (id, change) =>
      run(({ users }) => {
        const user = users.get(id);
        if (!user) return null;
        const changed = { ...user, ...change };
        users.set(id, changed);
        return { ...changed };
      }),

    isLocked: (id) => run(({ lockedUsers }) => lockedUsers.has(id)),
    setLocked: (id, since) =>
      run(({ users, lockedUsers }) => {
        if (since) lockedUsers.add(id);
        else lockedUsers.delete(id);
        return users.has(id);
      }),

    remove: (id) => run((store) => removeUser(store, id)),
  };
}
