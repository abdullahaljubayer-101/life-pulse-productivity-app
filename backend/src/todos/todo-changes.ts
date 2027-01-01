import { randomUUID } from "node:crypto";
import {
  changeDue,
  changeSteps,
  isNewest,
  newestParts,
  nextTodoOf,
  noDate,
  requireRoomForTodo,
  withNextIds,
  type ChangeTodo,
  type NewTodo,
} from "@life-pulse/shared";
import { fieldError } from "../common/errors/app-error.ts";
import { touchedParts, type Moment } from "../changes/moment.ts";

// Each function is `false` when the to-do is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addTodo(moment: Moment, id: string, input: Omit<NewTodo, "id">): Promise<boolean> {
  const { own, user, at, countNewThing } = moment;
  if (await own.todos.find(user.id, id)) return false;
  await countNewThing();
  requireRoomForTodo(await own.todos.count(user.id));
  const { title, notes, priority, projectId, categoryId } = input;
  return own.todos.add([
    {
      id,
      ownerId: user.id,
      title,
      notes,
      priority,
      projectId: await projectFor(moment, projectId),
      categoryId: await categoryFor(moment, categoryId),
      ...changeDue(noDate, input),
      steps: changeSteps([], input.steps, idOfNewStep(moment)),
      completedAt: null,
      createdAt: at,
      isSample: false,
      changedAt: null,
      fieldTimes: {},
      followsId: null,
      addedBy: null,
      assigneeId: null,
      completedBy: null,
    },
  ]);
}

export async function changeTodo(moment: Moment, id: string, input: ChangeTodo): Promise<boolean> {
  const { own, user, at } = moment;
  const todo = await own.todos.findToChange(user.id, id);
  if (!todo) return false;
  // A rule to repeat and the steps come in another form than they are saved, and the apps only send new ones.
  const known = { ...todo, repeat: undefined, steps: undefined };
  const { change, times } = newestParts(todo.fieldTimes, touchedParts(moment, known, input), at.toISOString());
  const { projectId, categoryId, steps, dueDay, dueTime, repeat, reminderMinutes, ...words } = change;
  return own.todos.change(user.id, id, {
    ...words,
    ...(projectId !== undefined && { projectId: await projectFor(moment, projectId) }),
    ...(categoryId !== undefined && { categoryId: await categoryFor(moment, categoryId) }),
    ...changeDue(todo, { dueDay, dueTime, repeat, reminderMinutes }),
    ...(steps && { steps: changeSteps(todo.steps, steps, idOfNewStep(moment)) }),
    changedAt: at,
    fieldTimes: times,
  });
}

/** Also `false` when the step is gone. */
export async function tickStep({ own, user, at }: Moment, id: string, stepId: string, isDone: boolean): Promise<boolean> {
  const todo = await own.todos.findToChange(user.id, id);
  if (!todo?.steps.some((step) => step.id === stepId)) return false;
  const { change, times } = newestParts(todo.fieldTimes, { [`step:${stepId}`]: isDone }, at.toISOString());
  if (Object.keys(change).length === 0) return true;
  const steps = todo.steps.map((step) => (step.id === stepId ? { ...step, isDone } : step));
  return own.todos.change(user.id, id, { steps, changedAt: at, fieldTimes: times });
}

/** Ticks it off or takes the tick back. One that repeats comes again in the same step, so it can never be lost in between. */
export async function tickTodo({ own, user, at, today, countNewThing }: Moment, id: string, isDone: boolean): Promise<boolean> {
  const { todos } = own;
  const todo = await todos.findToChange(user.id, id);
  if (!todo) return false;
  const moment = at.toISOString();
  if (!isNewest(todo.fieldTimes, "done", moment)) return true;
  const fieldTimes = { ...todo.fieldTimes, done: moment };
  // It is so already. Only the time counts, for a change from before that comes later.
  if ((todo.completedAt !== null) === isDone) return todos.change(user.id, id, { fieldTimes });

  if (isDone) {
    await todos.change(user.id, id, { completedAt: at, changedAt: at, fieldTimes });
    const next = nextTodoOf(todo, today);
    if (!next) return true;
    await countNewThing();
    let follower = { ...todo, ...next, completedAt: null, createdAt: at, changedAt: null, fieldTimes: {} };
    while (!(await todos.add([follower]))) follower = { ...follower, ...withNextIds(follower) };
    return true;
  }

  const next = await todos.findFollower(user.id, id);
  const isUntouched = next?.changedAt === null && next.completedAt === null;
  if (next && isUntouched) await todos.remove(user.id, next.id);
  // The next one is in use already, and goes on repeating. If this one did too, everything would come twice.
  if (next && !isUntouched) await todos.change(user.id, next.id, { followsId: null });
  const staysSingle = next !== null && !isUntouched;
  return todos.change(user.id, id, { completedAt: null, changedAt: at, fieldTimes, ...(staysSingle && { repeat: null }) });
}

export const removeTodo = ({ own, user }: Moment, id: string): Promise<boolean> => own.todos.remove(user.id, id);

// The database only knows that a project exists. That it belongs to this person is checked here.

async function projectFor({ own, user, isLate }: Moment, id: string | null): Promise<string | null> {
  if (id === null || (await own.projects.find(user.id, id))) return id;
  if (isLate) return null;
  throw fieldError("projectId", "This project is not here any more.");
}
async function categoryFor({ own, user, isLate }: Moment, id: string | null): Promise<string | null> {
  if (id === null || (await own.categories.find(user.id, id))?.kind === "todo") return id;
  if (isLate) return null;
  throw fieldError("categoryId", "This category is not here any more.");
}

/** Without internet, the phone gives a new step its id. In all other apps, an id that is not known is an old one, and is not taken over. */
const idOfNewStep = ({ isLate }: Moment) => (wanted: string | undefined): string => (isLate && wanted ? wanted : randomUUID());
