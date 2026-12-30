import { z } from "zod";

/** The answer of `GET /api/hello`. */
export const helloSchema = z.object({ message: z.string() });

export type Hello = z.infer<typeof helloSchema>;
