import { isNewest, nameIsTaken, requireRoomForCategory, type NewCategory } from "@life-pulse/shared";
import type { Moment } from "../changes/moment.ts";

// Each function is `false` when the category is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addCategory({ own, user, at, countNewThing }: Moment, id: string, { name, kind }: Omit<NewCategory, "id">): Promise<boolean> {
  const all = await own.categories.list(user.id);
  if (all.some((one) => one.id === id)) return false;
  await countNewThing();
  const isForTodos = kind === "todo";
  requireRoomForCategory(all.filter((one) => (one.kind === "todo") === isForTodos).length, isForTodos);
  await own.categories.add([{ id, ownerId: user.id, kind, name, createdAt: at, fieldTimes: {} }]);
  // The database leaves out a name that is there already.
  if (!(await own.categories.find(user.id, id))) throw nameIsTaken();
  return true;
}

export async function renameCategory({ own, user, at, isLate }: Moment, id: string, name: string): Promise<boolean> {
  const category = await own.categories.find(user.id, id);
  if (!category) return false;
  if (!isLate && name === category.name) return true;
  const moment = at.toISOString();
  if (!isNewest(category.fieldTimes, "name", moment)) return true;
  if (!(await own.categories.rename(user.id, id, name, { name: moment }))) throw nameIsTaken();
  return true;
}

export const removeCategory = ({ own, user }: Moment, id: string): Promise<boolean> => own.categories.remove(user.id, id);
