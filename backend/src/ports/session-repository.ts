import type { User } from "./user-repository.ts";

export interface Session {
  /** Only the hash of the token is kept, so a stolen copy of the table opens nothing. */
  tokenHash: string;
  userId: string;
  client: "web" | "phone";
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
}

export interface SessionRepository {
  create(session: Session): Promise<void>;

  /** Reads the session and its person in one step, because every request needs both. `null` when it is over. */
  find(tokenHash: string, now: Date): Promise<{ session: Session; user: User } | null>;

  prolong(tokenHash: string, times: { lastUsedAt: Date; expiresAt: Date }): Promise<void>;
  remove(tokenHash: string): Promise<void>;

  /** Ends all sessions of a person, or all except one. */
  removeAll(userId: string, exceptTokenHash?: string): Promise<void>;

  /** Ends the sessions that were not used for the longest time, so that only `count` stay. */
  keepNewest(userId: string, count: number): Promise<void>;

  /** Returns how many were removed. */
  removeExpired(now: Date): Promise<number>;
}
