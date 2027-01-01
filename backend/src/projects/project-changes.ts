import { newestParts, requireRoomForProject, type ChangeProject, type NewProject } from "@life-pulse/shared";
import { touchedParts, type Moment } from "../changes/moment.ts";

// Each function is `false` when the project is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addProject({ own, user, at, countNewThing }: Moment, id: string, { name, deadline }: Omit<NewProject, "id">): Promise<boolean> {
  if (await own.projects.find(user.id, id)) return false;
  await countNewThing();
  requireRoomForProject((await own.projects.list([user.id])).length);
  const isNew = { finishedAt: null, createdAt: at, isSample: false, changedAt: null, fieldTimes: {}, sharedBy: null };
  return own.projects.add([{ id, ownerId: user.id, name, deadline, ...isNew }]);
}

export async function changeProject(moment: Moment, id: string, input: ChangeProject): Promise<boolean> {
  const { own, user, at } = moment;
  const project = await own.projects.find(user.id, id);
  if (!project) return false;
  const { change, times } = newestParts(project.fieldTimes, touchedParts(moment, { ...project, isFinished: project.finishedAt !== null }, input), at.toISOString());
  const { isFinished, ...parts } = change;
  return own.projects.change(user.id, id, {
    ...parts,
    ...(isFinished !== undefined && { finishedAt: isFinished ? at : null }),
    changedAt: at,
    fieldTimes: times,
  });
}

/** Without `isWithTodos`, they stay and have no project any more. So do those that were added later in another place. */
export async function removeProject({ own, user, at }: Moment, id: string, isWithTodos: boolean): Promise<boolean> {
  if (!(await own.projects.find(user.id, id))) return false;
  if (isWithTodos) await own.todos.removeOfProject(user.id, id, at);
  return own.projects.remove(user.id, id);
}
