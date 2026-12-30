/** Everything that the in-memory database knows. Only plain data, so that it can be copied for a transaction. */
export interface Store {
  rateLimits: Map<string, { hits: number; expiresAt: Date }>;
}

export const emptyStore = (): Store => ({ rateLimits: new Map() });

/** Runs one step on the store, after all steps before it. */
export type RunStep = <T>(step: (store: Store) => T) => Promise<T>;
