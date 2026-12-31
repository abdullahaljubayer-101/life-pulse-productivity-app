import { weekdayOf } from "./days.ts";
import { reminderNames } from "./reminders.ts";
import type { RepeatChoice } from "./repeating.ts";
import { priorityNames } from "./todo-lists.ts";
import { canRemind, priorities, reminderChoices, type Category, type ChangeTodo, type Priority, type Project, type Todo } from "./todo.ts";

// The form for a to-do is long, and its parts hang together. Both apps show it with these rules.

/** What stands in the inputs. An empty text means that nothing is chosen. */
export interface TodoForm {
  title: string;
  notes: string;
  dueDay: string;
  dueTime: string;
  priority: Priority;
  categoryId: string;
  projectId: string;
  every: "never" | RepeatChoice["every"];
  weekdays: number[];
  until: string;
  reminder: string;
  /** `key` is only for the app: a new step has no id yet. */
  steps: { key: string; id?: string; title: string }[];
}

export const emptyTodoForm = (first: Partial<TodoForm> = {}): TodoForm => ({
  title: "",
  notes: "",
  dueDay: "",
  dueTime: "",
  priority: "normal",
  categoryId: "",
  projectId: "",
  every: "never",
  weekdays: [],
  until: "",
  reminder: "",
  steps: [],
  ...first,
});

export const todoFormOf = (todo: Todo): TodoForm => ({
  title: todo.title,
  notes: todo.notes,
  dueDay: todo.dueDay ?? "",
  dueTime: todo.dueTime ?? "",
  priority: todo.priority,
  categoryId: todo.category?.id ?? "",
  projectId: todo.project?.id ?? "",
  every: todo.repeat?.every ?? "never",
  weekdays: todo.repeat?.every === "week" ? todo.repeat.weekdays : [],
  until: todo.repeat?.until ?? "",
  reminder: todo.reminderMinutes === null ? "" : String(todo.reminderMinutes),
  steps: todo.steps.map(({ id, title }) => ({ key: id, id, title })),
});

let newSteps = 0;
export const newStep = (): TodoForm["steps"][number] => ({ key: `new-${++newSteps}`, title: "" });

/** Changes one input, and whatever makes no sense any more after that. */
export function changeTodoForm(before: TodoForm, change: Partial<TodoForm>): TodoForm {
  const after = { ...before, ...change };
  if (after.reminder && !canRemind(Number(after.reminder), after.dueTime !== "")) after.reminder = "0";
  if (after.every === "week" && after.dueDay) {
    // "Every week" starts with the weekday of the date, and follows it until somebody chooses more days.
    const oldDay = before.dueDay && weekdayOf(before.dueDay);
    const followsDate = after.weekdays.length === 1 && after.weekdays[0] === oldDay;
    if (before.every !== "week" || (change.dueDay && followsDate)) after.weekdays = [weekdayOf(after.dueDay)];
  }
  return after;
}

/** What the API gets. Without a date, it leaves out everything that needs one. Empty steps are forgotten lines. */
export function todoInputOf(form: TodoForm): ChangeTodo {
  const hasDay = form.dueDay !== "";
  return {
    title: form.title,
    notes: form.notes,
    dueDay: form.dueDay || null,
    dueTime: (hasDay && form.dueTime) || null,
    priority: form.priority,
    categoryId: form.categoryId || null,
    projectId: form.projectId || null,
    repeat: repeatOf(form),
    reminderMinutes: hasDay && form.reminder ? (Number(form.reminder) as ChangeTodo["reminderMinutes"]) : null,
    steps: form.steps.filter(({ title }) => title.trim()).map(({ id, title }) => ({ id, title })),
  };
}

/** Only what is new, so that saving a form does not take back what another device has changed in the meantime. */
export function changedParts(before: ChangeTodo, after: ChangeTodo): ChangeTodo {
  const isNew = (name: string) => JSON.stringify(before[name as keyof ChangeTodo]) !== JSON.stringify(after[name as keyof ChangeTodo]);
  return Object.fromEntries(Object.entries(after).filter(([name]) => isNew(name)));
}

/** `null` when it does not repeat, or when there is no date to start from. */
export function repeatOf({ dueDay, every, weekdays, until }: TodoForm): RepeatChoice | null {
  if (every === "never" || dueDay === "") return null;
  const end = { until: until || null };
  return every === "week" ? { every, weekdays, ...end } : { every, ...end };
}

const nothing = (name: string) => ({ value: "", name });
const named = ({ id, name }: { id: string; name: string }) => ({ value: id, name });

export const priorityOptions = priorities.map((value) => ({ value, name: priorityNames[value] }));
export const repeatOptions: { value: TodoForm["every"]; name: string }[] = [
  { value: "never", name: "Never" },
  { value: "day", name: "Every day" },
  { value: "week", name: "Chosen weekdays" },
  { value: "month", name: "Every month" },
  { value: "year", name: "Every year" },
];
export const categoryOptions = (categories: Category[]) => [nothing("No category"), ...categories.map(named)];
export const projectOptions = (projects: Project[]) => [nothing("No project"), ...projects.map(named)];
export function reminderOptions(dueTime: string) {
  const names = reminderNames(dueTime !== "");
  const fitting = reminderChoices.filter((minutes) => minutes in names);
  return [nothing("No reminder"), ...fitting.map((minutes) => ({ value: String(minutes), name: names[minutes]! }))];
}

/** The first one is on the chosen date, also when that is none of the chosen weekdays. */
export const startsOnOtherDay = ({ every, weekdays, dueDay }: TodoForm): boolean =>
  every === "week" && dueDay !== "" && weekdays.length > 0 && !weekdays.includes(weekdayOf(dueDay));
