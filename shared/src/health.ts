import { z } from "zod";

/** The answer of `GET /api/health`. */
export const healthSchema = z.object({
  status: z.literal("ok"),
  /** How long this copy of the API is running. A small number means that the request had to start it. */
  uptimeSeconds: z.number().nonnegative(),
});

export type Health = z.infer<typeof healthSchema>;
