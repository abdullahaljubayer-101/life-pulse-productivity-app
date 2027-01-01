import { z } from "zod";
import { daySchema, optionalTextSchema, textSchema, timeSchema } from "./inputs.ts";
import { newIdSchema } from "./new-id.ts";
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

const stepTitleSchema = textSchema(maxLengths.stepTitle, "Please write what this step is.");

const todoFields = {
  title: textSchema(maxLengths.title, "Please write what you want to do."),
  notes: optionalTextSchema(maxLengths.notes),
  dueDay: daySchema.nullable(),
  dueTime: timeSchema.nullable(),
  priority: z.enum(priorities, "Please choose from the list."),
  categoryId: z.uuid("Please choose from the list.").nullable(),
  projectId: z.uuid("Please choose from the list.").nullable(),
  repeat: repeatChoiceSchema.nullable(),
  reminderMinutes: z.literal(reminderChoices, "Please choose from the list.").nullable(),
  /** Only in a project of a group: the member who should do it. */
  assigneeId: z.uuid("Please choose from the list.").nullable(),
  /** All steps in their order. One without an id is new, and one that is missing here is removed. */
  steps: z
    .array(z.object({ id: z.uuid().optional(), title: stepTitleSchema }))
    .max(maxSteps, `A to-do has room for ${maxSteps} steps.`),
};

/** A new to-do needs only a title. */
export const newTodoSchema = z.object({
  id: newIdSchema,
  title: todoFields.title,
  notes: todoFields.notes.default(""),
  dueDay: todoFields.dueDay.default(null),
  dueTime: todoFields.dueTime.default(null),
  priority: todoFields.priority.default("normal"),
  categoryId: todoFields.categoryId.default(null),
  projectId: todoFields.projectId.default(null),
  repeat: todoFields.repeat.default(null),
  reminderMinutes: todoFields.reminderMinutes.default(null),
  assigneeId: todoFields.assigneeId.optional(),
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
  /** The group of its project. `null` for a private one, which has nobody to share it with. */
  group: named.nullable(),
  assignee: named.nullable(),
  /** Who has ticked it off in a group. */
  completedBy: named.nullable(),
  /** In a group, this is only for who has added it and for the owner of the group. */
  canDelete: z.boolean(),
});

/** Every answer with to-dos has them under this name, so both apps can show a quick change in all of them. */
export const todosSchema = z.object({ todos: z.array(todoSchema) });

export const newProjectSchema = z.object({
  id: newIdSchema,
  name: textSchema(maxLengths.projectName, "Please write a name."),
  deadline: daySchema.nullable().default(null),
  /** Makes it for this group. Without it, the project is private. */
  groupId: z.uuid("Please choose from the list.").nullable().optional(),
});
export const shareProjectSchema = z.object({ groupId: z.uuid("Please choose a group.") });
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
  /** `null` for a private one. */
  group: named.nullable(),
  /** Who has brought it into the group. `null` when this person has deleted the account. */
  sharedBy: named.nullable(),
  /** In a group, this is only for who has shared it. */
  canDelete: z.boolean(),
  canStopSharing: z.boolean(),
});
export const projectsSchema = z.object({ projects: z.array(projectSchema) });
/** `null` when it has gone back to somebody else. */
export const stoppedSharingSchema = z.object({ project: projectSchema.nullable() });
export const projectPageSchema = z.object({ project: projectSchema, todos: z.array(todoSchema) });

/** To-dos, spending and income have categories of their own. */
export const categoryKinds = ["todo", "spending", "income"] as const;
export type CategoryKind = (typeof categoryKinds)[number];

const categoryName = textSchema(maxLengths.categoryName, "Please write a name.");
export const newCategorySchema = z.object({ id: newIdSchema, name: categoryName, kind: z.enum(categoryKinds).default("todo") });
export const renameCategorySchema = z.object({ name: categoryName });
export const categorySchema = named;
export const moneyCategorySchema = named.extend({ kind: z.enum(["spending", "income"]) });
/** The ones of to-dos have a list of their own, so phone apps from before the money part still get what they know. */
export const categoriesSchema = z.object({ categories: z.array(categorySchema), money: z.array(moneyCategorySchema) });
/** Every account starts with these. The migration "0004-habits-money" gives the same to older accounts. */
export const firstCategories: Record<CategoryKind, readonly string[]> = {
  todo: ["Home", "Work", "Health", "Study"],
  spending: ["Food", "Rent", "Transport", "Fun", "Phone and internet"],
  income: ["Salary"],
};

export type Todo = z.infer<typeof todoSchema>;
export type Step = z.infer<typeof stepSchema>;
export type NewTodo = z.infer<typeof newTodoSchema>;
export type ChangeTodo = z.infer<typeof changeTodoSchema>;
export type Project = z.infer<typeof projectSchema>;
export type NewProject = z.infer<typeof newProjectSchema>;
export type ChangeProject = z.infer<typeof changeProjectSchema>;
export type Category = z.infer<typeof categorySchema>;
export type NewCategory = z.infer<typeof newCategorySchema>;
export type MoneyCategory = z.infer<typeof moneyCategorySchema>;
export type Categories = z.infer<typeof categoriesSchema>;
