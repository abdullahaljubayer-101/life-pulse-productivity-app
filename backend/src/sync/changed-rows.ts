import type { RowKind, Rows, sharedKinds } from "@life-pulse/shared";
import type { Repositories } from "../ports/database.ts";
import type { Changed } from "../ports/sync-repository.ts";

const text = (moment: Date | null) => moment?.toISOString() ?? null;

/**
 * The changed rows of each kind, as the phone keeps them. Named one by one, so a new column never leaves the API by
 * accident.
 */
export const changedRows: { [Kind in RowKind]: (own: Repositories, ownerId: string, changed: Changed) => Promise<Rows[Kind][]> } = {
  categories: async ({ categories }, ownerId, changed) =>
    (await categories.listChanged(ownerId, changed)).map(({ id, kind, name }) => ({ id, kind, name })),

  projects: async ({ projects }, ownerId, changed) =>
    (await projects.listChanged(ownerId, changed)).map(({ id, name, deadline, finishedAt, createdAt, isSample, sharedBy }) => ({
      id,
      name,
      deadline,
      finishedAt: text(finishedAt),
      createdAt: createdAt.toISOString(),
      isSample,
      groupId: null,
      sharedBy,
    })),

  todos: async ({ todos }, ownerId, changed) =>
    (await todos.listChanged(ownerId, changed)).map((todo) => ({
      id: todo.id,
      title: todo.title,
      notes: todo.notes,
      dueDay: todo.dueDay,
      dueTime: todo.dueTime,
      priority: todo.priority,
      categoryId: todo.categoryId,
      projectId: todo.projectId,
      repeat: todo.repeat,
      reminderMinutes: todo.reminderMinutes,
      steps: todo.steps.map(({ id, title, isDone }) => ({ id, title, isDone })),
      completedAt: text(todo.completedAt),
      createdAt: todo.createdAt.toISOString(),
      isSample: todo.isSample,
      changedAt: text(todo.changedAt),
      followsId: todo.followsId,
      groupId: null,
      addedBy: todo.addedBy,
      assigneeId: todo.assigneeId,
      completedBy: todo.completedBy,
    })),

  habits: async ({ habits }, ownerId, changed) =>
    (await habits.listChanged(ownerId, changed)).map(({ id, name, goal, unit, reminderTime, round, stoppedAt, createdAt, isSample }) => ({
      id,
      name,
      goal,
      unit,
      reminderTime,
      round,
      stoppedAt: text(stoppedAt),
      createdAt: createdAt.toISOString(),
      isSample,
    })),

  habitDays: async ({ habits }, ownerId, changed) =>
    (await habits.listChangedDays(ownerId, changed)).map(({ habitId, day, count, goal, round }) => ({ habitId, day, count, goal, round })),

  entries: async ({ money }, ownerId, changed) =>
    (await money.listChanged(ownerId, changed)).map(({ id, kind, amount, currency, note, categoryId, day, time, createdAt, isSample }) => ({
      id,
      kind,
      amount,
      currency,
      note,
      categoryId,
      day,
      time,
      createdAt: createdAt.toISOString(),
      isSample,
    })),

  budgets: async ({ money }, ownerId, changed) =>
    (await money.listChangedBudgets(ownerId, changed)).map(({ currency, month, amount, isSample }) => ({ currency, month, amount, isSample })),
};

/** The same for the two kinds that a group has. */
export const changedRowsOfGroup: { [Kind in (typeof sharedKinds)[number]]: (own: Repositories, groupId: string, changed: Changed) => Promise<Rows[Kind][]> } = {
  projects: async (own, groupId, changed) => (await changedRows.projects(own, groupId, changed)).map((row) => ({ ...row, groupId })),
  todos: async (own, groupId, changed) => (await changedRows.todos(own, groupId, changed)).map((row) => ({ ...row, groupId })),
};
