import { mayDeleteSharedTodo, type Todo } from "@life-pulse/shared";
import { viewerOf, type Moment } from "../changes/moment.ts";
import type { TodoWithNames } from "../ports/todo-repository.ts";

/** Named one by one, so a new column never leaves the API by accident. */
export const toTodo = (viewer: Pick<Moment, "user" | "groups">) => (todo: TodoWithNames): Todo => ({
  id: todo.id,
  title: todo.title,
  notes: todo.notes,
  dueDay: todo.dueDay,
  dueTime: todo.dueTime,
  priority: todo.priority,
  category: todo.category,
  project: todo.project,
  repeat: todo.repeat,
  reminderMinutes: todo.reminderMinutes,
  steps: todo.steps.map(({ id, title, isDone }) => ({ id, title, isDone })),
  completedAt: todo.completedAt?.toISOString() ?? null,
  createdAt: todo.createdAt.toISOString(),
  isSample: todo.isSample,
  group: todo.group,
  assignee: todo.assignee,
  completedBy: todo.completer,
  canDelete: !todo.group || mayDeleteSharedTodo(todo, viewerOf(viewer, todo.group.id)),
});
