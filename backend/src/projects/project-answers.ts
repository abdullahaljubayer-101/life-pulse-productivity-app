import type { Project } from "@life-pulse/shared";
import type { ProjectWithCounts } from "../ports/project-repository.ts";

/** Named one by one, so a new column never leaves the API by accident. */
export const toProject = (project: ProjectWithCounts): Project => ({
  id: project.id,
  name: project.name,
  deadline: project.deadline,
  finishedAt: project.finishedAt?.toISOString() ?? null,
  todoCount: project.todoCount,
  doneCount: project.doneCount,
  createdAt: project.createdAt.toISOString(),
  isSample: project.isSample,
});
