import { randomUUID } from "node:crypto";
import {
  changeDue,
  changeSteps,
  isNewest,
  mayDeleteSharedTodo,
  newestParts,
  nextTodoOf,
  noDate,
  requireRoomForSharedTodos,
  requireRoomForTodo,
  withNextIds,
  type ChangeTodo,
  type NewTodo,
} from "@life-pulse/shared";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { isShared, touchedParts, viewerOf, visibleOwners, type Moment } from "../changes/moment.ts";
import type { StoredTodo } from "../ports/todo-repository.ts";

// Each function is `false` when the to-do is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addTodo(moment: Moment, id: string, input: Omit<NewTodo, "id">): Promise<boolean> {
  const { own, user, at, ownerId, countNewThing } = moment;
  if (await own.todos.find(ownerId, id)) return false;
  const isInGroup = isShared(moment);
  // A guest of a demo has nothing of their own.
  if (user.kind === "guest" && !isInGroup) throw fieldError("projectId", "Please choose a project of this group.");
  await countNewThing();
  const count = await own.todos.count(ownerId);
  if (isInGroup) requireRoomForSharedTodos(count.all);
  else requireRoomForTodo(count);
  const { title, notes, priority, projectId, categoryId, assigneeId } = input;
  return own.todos.add([
    {
      id,
      ownerId,
      title,
      notes,
      priority,
      projectId: (await placeFor(moment, projectId)).projectId,
      categoryId: isInGroup ? null : await categoryFor(moment, categoryId),
      ...changeDue(noDate, input),
      steps: changeSteps([], input.steps, idOfNewStep(moment)),
      completedAt: null,
      createdAt: at,
      isSample: false,
      changedAt: null,
      fieldTimes: {},
      followsId: null,
      addedBy: isInGroup ? user.id : null,
      assigneeId: await assigneeFor(moment, ownerId, assigneeId ?? null),
      completedBy: null,
    },
  ]);
}

/** Every member can change a shared one. */
export async function changeTodo(moment: Moment, id: string, input: ChangeTodo): Promise<boolean> {
  const { own, at, ownerId } = moment;
  const todo = await own.todos.findToChange(ownerId, id);
  if (!todo) return false;
  // A rule to repeat and the steps come in another form than they are saved, and the apps only send new ones.
  const known = { ...todo, repeat: undefined, steps: undefined };
  const { change, times } = newestParts(todo.fieldTimes, touchedParts(moment, known, input), at.toISOString());
  const { projectId, categoryId, assigneeId, steps, dueDay, dueTime, repeat, reminderMinutes, ...words } = change;
  const place = projectId === undefined ? null : await placeFor(moment, projectId, todo);
  const newOwnerId = place?.ownerId ?? ownerId;
  return own.todos.change(ownerId, id, {
    ...words,
    ...(place && { projectId: place.projectId }),
    ...(categoryId !== undefined && !isShared(moment) && { categoryId: await categoryFor(moment, categoryId) }),
    ...(assigneeId !== undefined && { assigneeId: await assigneeFor(moment, newOwnerId, assigneeId) }),
    ...changeDue(todo, { dueDay, dueTime, repeat, reminderMinutes }),
    ...(steps && { steps: changeSteps(todo.steps, steps, idOfNewStep(moment)) }),
    ...(newOwnerId !== ownerId && (await goIntoGroup(moment, todo, newOwnerId))),
    changedAt: at,
    fieldTimes: times,
  });
}

/** A private to-do becomes one of the group. */
async function goIntoGroup({ own, user }: Moment, { id, followsId, completedAt }: StoredTodo, groupId: string): Promise<Partial<StoredTodo>> {
  requireRoomForSharedTodos((await own.todos.count(groupId)).all);
  // If it repeats, it goes on in the group. Without this, taking back the tick of the one before would start a second row of them.
  if (followsId) await own.todos.change(user.id, followsId, { repeat: null });
  const next = await own.todos.findFollower(user.id, id);
  if (next) await own.todos.change(user.id, next.id, { followsId: null });
  return { ownerId: groupId, categoryId: null, addedBy: user.id, followsId: null, ...(completedAt && { repeat: null }) };
}

/** Also `false` when the step is gone. */
export async function tickStep({ own, ownerId, at }: Moment, id: string, stepId: string, isDone: boolean): Promise<boolean> {
  const todo = await own.todos.findToChange(ownerId, id);
  if (!todo?.steps.some((step) => step.id === stepId)) return false;
  const { change, times } = newestParts(todo.fieldTimes, { [`step:${stepId}`]: isDone }, at.toISOString());
  if (Object.keys(change).length === 0) return true;
  const steps = todo.steps.map((step) => (step.id === stepId ? { ...step, isDone } : step));
  return own.todos.change(ownerId, id, { steps, changedAt: at, fieldTimes: times });
}

/** Ticks it off or takes the tick back. One that repeats comes again in the same step, so it can never be lost in between. */
export async function tickTodo(now: Moment, id: string, isDone: boolean): Promise<boolean> {
  const { own, user, ownerId, at, today, countNewThing } = now;
  const { todos } = own;
  const todo = await todos.findToChange(ownerId, id);
  if (!todo) return false;
  const moment = at.toISOString();
  if (!isNewest(todo.fieldTimes, "done", moment)) return true;
  const fieldTimes = { ...todo.fieldTimes, done: moment };
  // It is so already. Only the time counts, for a change from before that comes later.
  if ((todo.completedAt !== null) === isDone) return todos.change(ownerId, id, { fieldTimes });

  if (isDone) {
    await todos.change(ownerId, id, { completedAt: at, completedBy: isShared(now) ? user.id : null, changedAt: at, fieldTimes });
    const next = nextTodoOf(todo, today);
    if (!next) return true;
    await countNewThing();
    let follower = { ...todo, ...next, completedAt: null, completedBy: null, createdAt: at, changedAt: null, fieldTimes: {} };
    while (!(await todos.add([follower]))) follower = { ...follower, ...withNextIds(follower) };
    return true;
  }

  const next = await todos.findFollower(ownerId, id);
  const isUntouched = next?.changedAt === null && next.completedAt === null;
  if (next && isUntouched) await todos.remove(ownerId, next.id);
  // The next one is in use already, and goes on repeating. If this one did too, everything would come twice.
  if (next && !isUntouched) await todos.change(ownerId, next.id, { followsId: null });
  const staysSingle = next !== null && !isUntouched;
  return todos.change(ownerId, id, { completedAt: null, completedBy: null, changedAt: at, fieldTimes, ...(staysSingle && { repeat: null }) });
}

export async function removeTodo(moment: Moment, id: string): Promise<boolean> {
  const { own, ownerId } = moment;
  if (isShared(moment)) {
    const todo = await own.todos.find(ownerId, id);
    if (todo && !mayDeleteSharedTodo(todo, viewerOf(moment, ownerId))) {
      throw new AppError("not_allowed", "Only who has added this to-do and the owner of the group can delete it.");
    }
  }
  return own.todos.remove(ownerId, id);
}

// The database only knows that a project, a category and a person exist. That they fit is checked here.

interface Place {
  ownerId: string;
  projectId: string | null;
}
/** `before` is where the to-do is now. One of a group never leaves it, because the others would lose it. */
async function placeFor(moment: Moment, projectId: string | null, before?: Place): Promise<Place> {
  const { own, user, ownerId, isLate } = moment;
  const project = projectId === null ? null : await own.projects.findIn(visibleOwners(moment), projectId);
  if (before && isShared(moment)) {
    if (project?.ownerId === ownerId) return { ownerId, projectId };
    if (isLate) return before;
    throw fieldError("projectId", "A to-do of a group can only go to another project of the same group.");
  }
  if (project) return { ownerId: project.ownerId, projectId };
  if (projectId === null || isLate) return { ownerId: user.id, projectId: null };
  throw fieldError("projectId", "This project is not here any more.");
}
async function categoryFor({ own, user, isLate }: Moment, id: string | null): Promise<string | null> {
  if (id === null || (await own.categories.find(user.id, id))?.kind === "todo") return id;
  if (isLate) return null;
  throw fieldError("categoryId", "This category is not here any more.");
}
async function assigneeFor({ own, user, isLate }: Moment, ownerId: string, id: string | null): Promise<string | null> {
  if (id === null) return null;
  const isMember = ownerId !== user.id && (await own.groups.listMembers([ownerId])).some(({ userId }) => userId === id);
  if (isMember) return id;
  if (isLate) return null;
  throw fieldError("assigneeId", ownerId === user.id ? "Only a to-do of a group can be given to somebody." : "This person is not in the group any more.");
}

/** Without internet, the phone gives a new step its id. In all other apps, an id that is not known is an old one, and is not taken over. */
const idOfNewStep = ({ isLate }: Moment) => (wanted: string | undefined): string => (isLate && wanted ? wanted : randomUUID());
