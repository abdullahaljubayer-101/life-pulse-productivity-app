/** One visitor of the demo with a private copy of everything. */
export interface Visit {
  id: string;
  createdAt: Date;
  /** From then on it cannot be opened, also when the cleanup is late. */
  endsAt: Date;
}

export interface VisitRepository {
  create(visit: Visit): Promise<void>;
  find(id: string): Promise<Visit | null>;

  /** The visits that are open now, and when the first one of them ends. */
  countOpen(now: Date): Promise<{ count: number; firstEnd: Date | null }>;

  /** Removes a visit with its people and everything they have. Their files go on the list of files to remove. */
  remove(id: string): Promise<void>;

  /** The same for visits that have ended, the oldest first and at most `limit`. Returns how many. */
  removeEnded(now: Date, limit: number): Promise<number>;
}
