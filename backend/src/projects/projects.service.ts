import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { ChangeProject, NewProject, Project, Todo } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf, room } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";
import { toProject } from "./project-answers.ts";

/** Every method takes the session, so nobody can ask for the projects of somebody else. */
@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  async list({ user }: CurrentSession): Promise<Project[]> {
    return (await this.database.repositories.projects.list(user.id)).map(toProject);
  }

  /** The project with all its to-dos. */
  async show({ user }: CurrentSession, id: string): Promise<{ project: Project; todos: Todo[] }> {
    const { projects, todos } = this.database.repositories;
    const project = await projects.find(user.id, id);
    if (!project) throw notHere("project");
    return { project: toProject(project), todos: (await todos.listOfProject(user.id, id)).map(toTodo) };
  }

  async add(current: CurrentSession, { id = randomUUID(), name, deadline }: NewProject): Promise<Project> {
    const { user } = current;
    const { projects } = this.database.repositories;
    // The answer to the first try got lost, so the app sends it again.
    if (await projects.find(user.id, id)) return this.change(current, id, { name, deadline });
    await this.limiter.take(newThingsOf(user), user.id);
    if ((await projects.list(user.id)).length >= room.projects) {
      throw new AppError("not_allowed", `There is room for ${room.projects} projects. Please delete some old ones first.`);
    }
    const project = {
      id,
      ownerId: user.id,
      name,
      deadline,
      finishedAt: null,
      createdAt: new Date(),
      isSample: false,
      changedAt: null,
    };
    // Both tries can come at the same moment. For an id of somebody else, the change finds nothing.
    if (!(await projects.add([project]))) return this.change(current, id, { name, deadline });
    return toProject({ ...project, todoCount: 0, doneCount: 0 });
  }

  async change({ user }: CurrentSession, id: string, { name, deadline, isFinished }: ChangeProject): Promise<Project> {
    await this.limiter.take(limits.changes, user.id);
    const { projects } = this.database.repositories;
    const now = new Date();
    await projects.change(user.id, id, {
      ...(name !== undefined && { name }),
      ...(deadline !== undefined && { deadline }),
      ...(isFinished !== undefined && { finishedAt: isFinished ? now : null }),
      changedAt: now,
    });
    const project = await projects.find(user.id, id);
    if (!project) throw notHere("project");
    return toProject(project);
  }

  async remove({ user }: CurrentSession, id: string, todosToo: boolean): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    await this.database.transaction(async ({ projects, todos }) => {
      if (todosToo) await todos.removeOfProject(user.id, id);
      if (!(await projects.remove(user.id, id))) throw notHere("project");
    });
  }
}
