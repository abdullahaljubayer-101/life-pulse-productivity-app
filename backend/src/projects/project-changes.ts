import {
  mayDeleteSharedProject,
  mayStopSharing,
  newestParts,
  requireRoomForProject,
  requireRoomForSharedProject,
  requireRoomForSharedTodos,
  type ChangeProject,
  type NewProject,
} from "@life-pulse/shared";
import { addNotice } from "../chat/notices.ts";
import { isShared, touchedParts, viewerOf, type Moment } from "../changes/moment.ts";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import type { Repositories } from "../ports/database.ts";

// Each function is `false` when the project is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addProject(moment: Moment, id: string, { name, deadline, groupId }: Omit<NewProject, "id">): Promise<boolean> {
  const { own, user, at, ownerId, countNewThing } = moment;
  if (await own.projects.find(ownerId, id)) return false;
  const group = groupFor(moment, groupId ?? null);
  await countNewThing();
  if (group) requireRoomForSharedProject((await own.projects.list([group])).length);
  else requireRoomForProject((await own.projects.list([user.id])).length);
  const isNew = { finishedAt: null, createdAt: at, isSample: false, changedAt: null, fieldTimes: {} };
  const isAdded = await own.projects.add([{ id, ownerId: group ?? user.id, name, deadline, ...isNew, sharedBy: group && user.id }]);
  if (isAdded && group) await addNotice(own, group, { kind: "shared", byId: user.id, text: name });
  return isAdded;
}

/** Every member can change a shared one. */
export async function changeProject(moment: Moment, id: string, input: ChangeProject): Promise<boolean> {
  const { own, ownerId, at } = moment;
  const project = await own.projects.find(ownerId, id);
  if (!project) return false;
  const { change, times } = newestParts(project.fieldTimes, touchedParts(moment, { ...project, isFinished: project.finishedAt !== null }, input), at.toISOString());
  const { isFinished, ...parts } = change;
  return own.projects.change(ownerId, id, {
    ...parts,
    ...(isFinished !== undefined && { finishedAt: isFinished ? at : null }),
    changedAt: at,
    fieldTimes: times,
  });
}

/** Without `isWithTodos`, they stay and have no project any more. So do those that were added later in another place. */
export async function removeProject(moment: Moment, id: string, isWithTodos: boolean): Promise<boolean> {
  const { own, ownerId, at } = moment;
  const project = await own.projects.find(ownerId, id);
  if (!project) return false;
  if (isShared(moment)) {
    if (!mayDeleteSharedProject(project, viewerOf(moment, ownerId))) {
      throw new AppError("not_allowed", project.sharer ? `Only ${project.sharer.name} can delete this project, because ${project.sharer.name} has shared it.` : "Only the owner of the group can delete this project.");
    }
    if (!isWithTodos) throw new AppError("not_allowed", "A project of a group is deleted together with its to-dos.");
    await own.todos.removeOfProject(ownerId, id, new Date());
  } else if (isWithTodos) await own.todos.removeOfProject(ownerId, id, at);
  return own.projects.remove(ownerId, id);
}

/** Gives an own project with all its to-dos to a group. */
export async function shareProject(moment: Moment, id: string, groupId: string): Promise<boolean> {
  const { own, user, ownerId } = moment;
  const project = await own.projects.find(ownerId, id);
  if (!project) return false;
  const group = groupFor(moment, groupId)!;
  // The answer to the first try got lost.
  if (ownerId === group) return true;
  if (isShared(moment)) throw new AppError("not_allowed", "This project belongs to another group. Please stop sharing it there first.");
  requireRoomForSharedProject((await own.projects.list([group])).length);
  requireRoomForSharedTodos((await own.todos.count(group)).all, project.todoCount);
  const isMoved = await own.projects.move(user.id, id, group, user.id);
  if (isMoved) await addNotice(own, group, { kind: "shared", byId: user.id, text: project.name });
  return isMoved;
}

/** Gives it back to who has shared it, also when this person has left the group. Nothing is lost, so there are no limits. */
export async function stopSharing(moment: Moment, id: string): Promise<boolean> {
  const { own, ownerId } = moment;
  const project = await own.projects.find(ownerId, id);
  if (!project || !isShared(moment)) return project !== null;
  if (!mayStopSharing(project, viewerOf(moment, ownerId))) {
    throw new AppError("not_allowed", project.sharer ? `Only ${project.sharer.name} and the owner of the group can do this.` : "Whoever has shared this project is not here any more, so it stays in the group.");
  }
  await own.sync.takeTurn(project.sharedBy!);
  const isMoved = await own.projects.move(ownerId, id, project.sharedBy!, null);
  if (isMoved) await addNotice(own, ownerId, { kind: "stopped", byId: moment.user.id, text: project.name });
  return isMoved;
}

/** Before a group is deleted. Each project goes back to who has shared it, and what has nobody goes with the group. */
export async function giveProjectsBack(own: Repositories, groupId: string): Promise<void> {
  const shared = (await own.projects.list([groupId])).flatMap(({ id, sharedBy }) => (sharedBy ? [{ id, sharedBy }] : []));
  for (const person of [...new Set(shared.map(({ sharedBy }) => sharedBy))].sort()) await own.sync.takeTurn(person);
  for (const { id, sharedBy } of shared) await own.projects.move(groupId, id, sharedBy, null);
}

/** `null` for a private project. */
function groupFor({ user, groups, isLate }: Moment, groupId: string | null): string | null {
  if (groupId === null) return null;
  if (user.kind === "guest") throw new AppError("not_allowed", "Only members with an account can bring a project into the group.");
  if (groups.some(({ id }) => id === groupId)) return groupId;
  // The person has left the group before the phone could send it. So it stays a private project.
  if (isLate) return null;
  throw fieldError("groupId", "This group is not here any more.");
}
