export interface RateLimitWindow {
  /** What is counted, for example `health:3f9a...`. Never a plain email or IP address. */
  bucket: string;
  windowStart: Date;
  expiresAt: Date;
}

export interface RateLimitRepository {
  /** Counts one more hit and returns the new number. Hits that arrive together are all counted. */
  hit(window: RateLimitWindow): Promise<number>;

  /** Counts `hits` more, but only if they all fit below `max`. Says whether they did. */
  hitIfRoom(window: RateLimitWindow, hits: number, max: number): Promise<boolean>;

  /** Returns how many windows were deleted. */
  deleteExpired(now: Date): Promise<number>;
}
