import { z } from "zod";

/** The answer of `GET /api/health`. It only comes when the database has answered too. */
export const healthSchema = z.object({
  status: z.literal("ok"),
  /** In "memory", everything is gone when the API stops. That is only for a computer, never for the live site. */
  database: z.enum(["postgres", "memory"]),
  /** How long this copy of the API is running. A small number means that the request had to start it. */
  uptimeSeconds: z.number().nonnegative(),
});

export type Health = z.infer<typeof healthSchema>;
