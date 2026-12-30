import type { EmailCodeRepository } from "../../../ports/email-code-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemoryEmailCodeRepository(run: RunStep): EmailCodeRepository {
  return {
    create: (code) =>
      run(({ emailCodes }) => {
        emailCodes.set(code.id, { ...code });
      }),

    claimTry: (id, purpose, { now, maxTries }) =>
      run(({ emailCodes }) => {
        const code = emailCodes.get(id);
        const isOpen = code?.purpose === purpose && !code.usedAt && code.expiresAt > now && code.tries < maxTries;
        if (!code || !isOpen) return null;
        code.tries += 1;
        return { ...code };
      }),

    prolong: (id, expiresAt) =>
      run(({ emailCodes }) => {
        const code = emailCodes.get(id);
        if (code) code.expiresAt = expiresAt;
      }),

    use: (id, now) =>
      run(({ emailCodes }) => {
        const code = emailCodes.get(id);
        if (!code || code.usedAt || code.expiresAt <= now) return false;
        code.usedAt = now;
        return true;
      }),

    giveBack: (id, expiresAt) =>
      run(({ emailCodes }) => {
        const code = emailCodes.get(id);
        if (code) Object.assign(code, { usedAt: null, expiresAt });
      }),

    removeExpired: (now) =>
      run(({ emailCodes }) => {
        const expired = [...emailCodes.values()].filter(({ expiresAt }) => expiresAt <= now);
        for (const { id } of expired) emailCodes.delete(id);
        return expired.length;
      }),
  };
}
