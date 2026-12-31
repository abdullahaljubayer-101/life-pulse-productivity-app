import { z } from "zod";
import { isDay, isTime } from "./days.ts";
import type { RepeatChoice, RepeatRule } from "./repeating.ts";

// What both apps send and get for to-dos, projects and categories. The messages stand under the inputs.

/** How much there can be, so that nobody fills the free database. The API counts it. */
export const maxLengths = { title: 200, notes: 1000, stepTitle: 100, projectName: 100, categoryName: 40, search: 100 } as const;
export const maxSteps = 20;

export const priorities = ["high", "normal", "low"] as const;
export type Priority = (typeof priorities)[number];

/** How many minutes before its time a to-do reminds. A to-do without a time has only "0" and "1440", both at 9 am. */
export const reminderChoices = [0, 10, 60, 1440] as const;
export type ReminderMinutes = (typeof reminderChoices)[number];
export const reminderTimeWithoutTime = "09:00";
export const canRemind = (minutes: number, hasTime: boolean): boolean => hasTime || minutes === 0 || minutes === 1440;

const text = (max: number, empty: string) =>
  z.string(empty).trim().min(1, empty).max(max, `Please use ${max} letters or less.`);

export const daySchema = z.string("Please choose a date.").refine(isDay, "Please choose a date from the calendar.");
const timeSchema = z.string("Please choose a time.").refine(isTime, "Please choose a time, like 5:30 pm.");

const until = daySchema.nullable();
const weekdays = z
  .array(z.int().min(1).max(7), "Please choose at least one day.")
  .min(1, "Please choose at least one day.")
  .max(7);

const repeatChoiceSchema = z.discriminatedUnion(
  "every",
  [
    z.object({ every: z.literal("day"), until }),
    z.object({ every: z.literal("week"), weekdays, until }),
    z.object({ every: z.literal("month"), until }),
    z.object({ every: z.literal("year"), until }),
  ],
  "Please choose from the list.",
) satisfies z.ZodType<RepeatChoice>;

const repeatRuleSchema = z.discriminatedUnion("every", [
  z.object({ every: z.literal("day"), until: z.string().nullable() }),
  z.object({ every: z.literal("week"), weekdays: z.array(z.number()), until: z.string().nullable() }),
  z.object({ every: z.literal("month"), date: z.number(), until: z.string().nullable() }),
  z.object({ every: z.literal("year"), month: z.number(), date: z.number(), until: z.string().nullable() }),
]) satisfies z.ZodType<RepeatRule>;

const stepTitleSchema = text(maxLengths.stepTitle, "Please write what this step is.");

const todoFields = {
  title: text(maxLengths.title, "Please write what you want to do."),
  notes: z.string().trim().max(maxLengths.notes, `Please use ${maxLengths.notes} letters or less.`),
  dueDay: daySchema.nullable(),
  dueTime: timeSchema.nullable(),
  priority: z.enum(priorities, "Please choose from the list."),
  categoryId: z.uuid("Please choose from the list.").nullable(),
  projectId: z.uuid("Please choose from the list.").nullable(),
  repeat: repeatChoiceSchema.nullable(),
  reminderMinutes: z.literal(reminderChoices, "Please choose from the list.").nullable(),
  /** All steps in their order. One without an id is new, and one that is missing here is removed. */
  steps: z
    .array(z.object({ id: z.uuid().optional(), title: stepTitleSchema }))
    .max(maxSteps, `A to-do has room for ${maxSteps} steps.`),
};

/** A new to-do needs only a title. */
export const newTodoSchema = z.object({
  title: todoFields.title,
  notes: todoFields.notes.default(""),
  dueDay: todoFields.dueDay.default(null),
  dueTime: todoFields.dueTime.default(null),
  priority: todoFields.priority.default("normal"),
  categoryId: todoFields.categoryId.default(null),
  projectId: todoFields.projectId.default(null),
  repeat: todoFields.repeat.default(null),
  reminderMinutes: todoFields.reminderMinutes.default(null),
  steps: todoFields.steps.default([]),
});
export const changeTodoSchema = z.object(todoFields).partial();
export const changeStepSchema = z.object({ isDone: z.boolean() });

const named = z.object({ id: z.uuid(), name: z.string() });

export const stepSchema = z.object({ id: z.uuid(), title: z.string(), isDone: z.boolean() });

export const todoSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  notes: z.string(),
  /** Like "2026-12-31". */
  dueDay: z.string().nullable(),
  /** Like "17:30", in the time zone of the person. Without one, it can be done at any time of the day. */
  dueTime: z.string().nullable(),
  priority: z.enum(priorities),
  category: named.nullable(),
  project: named.nullable(),
  repeat: repeatRuleSchema.nullable(),
  reminderMinutes: z.number().nullable(),
  steps: z.array(stepSchema),
  completedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  /** One of the examples that a new account starts with. */
  isSample: z.boolean(),
});

/** Every answer with to-dos has them under this name, so both apps can show a quick change in all of them. */
export const todosSchema = z.object({ todos: z.array(todoSchema) });

export const newProjectSchema = z.object({
  name: text(maxLengths.projectName, "Please write a name."),
  deadline: daySchema.nullable().default(null),
});
export const changeProjectSchema = z
  .object({ name: newProjectSchema.shape.name, deadline: daySchema.nullable(), isFinished: z.boolean() })
  .partial();
/** What happens to the to-dos of a project that is deleted. */
export const deleteProjectSchema = z.object({ todos: z.enum(["keep", "delete"]).default("keep") });

export const projectSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  deadline: z.string().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  /** Counted from the to-dos with each question, so they cannot be wrong. */
  todoCount: z.number(),
  doneCount: z.number(),
  createdAt: z.iso.datetime(),
  isSample: z.boolean(),
});
export const projectsSchema = z.object({ projects: z.array(projectSchema) });
export const projectPageSchema = z.object({ project: projectSchema, todos: z.array(todoSchema) });

export const newCategorySchema = z.object({ name: text(maxLengths.categoryName, "Please write a name.") });
export const categorySchema = named;
export const categoriesSchema = z.object({ categories: z.array(categorySchema) });
/** Every account starts with these. */
export const firstCategories = ["Home", "Work", "Health", "Study"] as const;

/** At most this many days at once. A page of the calendar has one month. */
export const longestCalendar = 62;
export const calendarQuestionSchema = z.object({ from: daySchema, to: daySchema });
/** `todos` has the ones of these days, and the open ones that come again until then. */
export const calendarSchema = z.object({ todos: z.array(todoSchema), projects: z.array(projectSchema) });

export const searchQuestionSchema = z.object({
  text: z.string("Please write what you are looking for.").trim().min(1).max(maxLengths.search, "This is too long."),
});
export const searchSchema = z.object({ todos: z.array(todoSchema), projects: z.array(projectSchema) });

/** What "Remove the sample data" would delete. `changed` are the ones that the person has changed or ticked off. */
export const samplesSchema = z.object({ todos: z.number(), projects: z.number(), changed: z.number() });

export type Todo = z.infer<typeof todoSchema>;
export type Step = z.infer<typeof stepSchema>;
export type NewTodo = z.infer<typeof newTodoSchema>;
export type ChangeTodo = z.infer<typeof changeTodoSchema>;
export type Project = z.infer<typeof projectSchema>;
export type NewProject = z.infer<typeof newProjectSchema>;
export type ChangeProject = z.infer<typeof changeProjectSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Samples = z.infer<typeof samplesSchema>;
