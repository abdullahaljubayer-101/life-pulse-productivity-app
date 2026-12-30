/** The Postgres schema that holds every table of this app. My other apps have their own, and nothing here touches them. */
export const schemaName = "life_pulse";

export interface Tables {
  rate_limits: RateLimitTable;
}

interface RateLimitTable {
  bucket: string;
  window_start: Date;
  hits: number;
  expires_at: Date;
}
