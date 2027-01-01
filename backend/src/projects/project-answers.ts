import { mayDeleteSharedProject, mayStopSharing, type Project } from "@life-pulse/shared";
import { viewerOf, type Moment } from "../changes/moment.ts";
import type { ProjectWithCounts } from "../ports/project-repository.ts";

/** Named one by one, so a new column never leaves the API by accident. */
export const toProject = (viewer: Pick<Moment, "user" | "groups">) => (project: ProjectWithCounts): Project => ({
  id: project.id,
  name: project.name,
  deadline: project.deadline,
  finishedAt: project.finishedAt?.toISOString() ?? null,
  todoCount: project.todoCount,
  doneCount: project.doneCount,
  createdAt: project.createdAt.toISOString(),
  isSample: project.isSample,
  group: project.group,
  sharedBy: project.sharer,
  canDelete: !project.group || mayDeleteSharedProject(project, viewerOf(viewer, project.group.id)),
  canStopSharing: project.group !== null && mayStopSharing(project, viewerOf(viewer, project.group.id)),
});
