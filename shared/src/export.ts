import { z } from "zod";
import { profileSchema } from "./account.ts";
import { projectSchema, todoSchema } from "./todo.ts";

/** Everything that belongs to one person, to take along. It grows with each part of the app. */
export const exportSchema = z.object({
  app: z.literal("Life Pulse"),
  exportedAt: z.iso.datetime(),
  profile: profileSchema.pick({ name: true, email: true, timeZone: true, currency: true, theme: true, createdAt: true }),
  photo: z.object({ type: z.string(), base64: z.string() }).nullable(),
  todos: z.array(todoSchema),
  projects: z.array(projectSchema),
  categories: z.array(z.string()),
});

export type Export = z.infer<typeof exportSchema>;
