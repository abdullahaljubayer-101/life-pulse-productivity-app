import type { SessionRepository } from "../../../ports/session-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemorySessionRepository(run: RunStep): SessionRepository {
  return {
    create: (session) =>
      run(({ sessions }) => {
        sessions.set(session.tokenHash, { ...session });
      }),

    find: (tokenHash, now) =>
      run(({ sessions, users }) => {
        const session = sessions.get(tokenHash);
        const user = session && session.expiresAt > now ? users.get(session.userId) : undefined;
        return session && user ? structuredClone({ session, user }) : null;
      }),

    prolong: (tokenHash, times) =>
      run(({ sessions }) => {
        const session = sessions.get(tokenHash);
        if (session) Object.assign(session, times);
      }),

    remove: (tokenHash) => run(({ sessions }) => void sessions.delete(tokenHash)),

    removeAll: (userId, exceptTokenHash) =>
      run(({ sessions }) => {
        for (const [key, session] of sessions) {
          if (session.userId === userId && key !== exceptTokenHash) sessions.delete(key);
        }
      }),

    keepNewest: (userId, count) =>
      run(({ sessions }) => {
        const own = [...sessions.values()].filter((session) => session.userId === userId);
        own.sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime());
        for (const { tokenHash } of own.slice(count)) sessions.delete(tokenHash);
      }),

    removeExpired: (now) =>
      run(({ sessions }) => {
        const expired = [...sessions.values()].filter(({ expiresAt }) => expiresAt <= now);
        for (const { tokenHash } of expired) sessions.delete(tokenHash);
        return expired.length;
      }),
  };
}
