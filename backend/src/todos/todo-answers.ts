import type { Todo } from "@life-pulse/shared";
import type { TodoWithNames } from "../ports/todo-repository.ts";

/** Named one by one, so a new column never leaves the API by accident. */
export const toTodo = (todo: TodoWithNames): Todo => ({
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
});
