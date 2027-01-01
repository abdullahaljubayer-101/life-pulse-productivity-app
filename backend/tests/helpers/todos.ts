import { randomUUID } from "node:crypto";
import type { CategoryKind, Step } from "@life-pulse/shared";
import type { StoredCategory } from "../../src/ports/category-repository.ts";
import type { StoredProject } from "../../src/ports/project-repository.ts";
import type { StoredTodo } from "../../src/ports/todo-repository.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { noon } from "./people.ts";

export const aCategory = (owner: User, name: string, kind: CategoryKind = "todo"): StoredCategory => ({
  id: randomUUID(),
  ownerId: owner.id,
  kind,
  name,
  createdAt: noon,
  fieldTimes: {},
});

export const aProject = (owner: { id: string }, change: Partial<StoredProject> = {}): StoredProject => ({
  id: randomUUID(),
  ownerId: owner.id,
  name: "Trip",
  deadline: null,
  finishedAt: null,
  createdAt: noon,
  isSample: false,
  changedAt: null,
  fieldTimes: {},
  sharedBy: null,
  ...change,
});

export const aTodo = (owner: { id: string }, change: Partial<StoredTodo> = {}): StoredTodo => ({
  id: randomUUID(),
  ownerId: owner.id,
  projectId: null,
  categoryId: null,
  title: "Buy milk",
  notes: "",
  dueDay: null,
  dueTime: null,
  priority: "normal",
  repeat: null,
  reminderMinutes: null,
  completedAt: null,
  createdAt: noon,
  isSample: false,
  changedAt: null,
  fieldTimes: {},
  followsId: null,
  addedBy: null,
  assigneeId: null,
  completedBy: null,
  steps: [],
  ...change,
});

export const aStep = (title: string, isDone = false): Step => ({ id: randomUUID(), title, isDone });
