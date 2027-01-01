import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { ChangeProject, NewProject, Project, Todo } from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";
import { toProject } from "./project-answers.ts";
import { addProject, changeProject, removeProject } from "./project-changes.ts";

/** Every method takes the session, so nobody can ask for the projects of somebody else. */
@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
  ) {}

  async list({ user }: CurrentSession): Promise<Project[]> {
    return (await this.database.repositories.projects.list([user.id])).map(toProject);
  }

  /** The project with all its to-dos. */
  async show(current: CurrentSession, id: string): Promise<{ project: Project; todos: Todo[] }> {
    const project = await this.find(current, id);
    return { project, todos: (await this.database.repositories.todos.listOfProject(current.user.id, id)).map(toTodo) };
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewProject): Promise<Project> {
    // The id is there when the answer to the first try got lost, so the app sends it again.
    await this.changes.now(current.user, async (moment) => (await addProject(moment, id, input)) || changeProject(moment, id, input));
    return this.find(current, id);
  }

  async change(current: CurrentSession, id: string, input: ChangeProject): Promise<Project> {
    await this.changes.now(current.user, (moment) => changeProject(moment, id, input));
    return this.find(current, id);
  }

  async remove({ user }: CurrentSession, id: string, isWithTodos: boolean): Promise<void> {
    if (!(await this.changes.now(user, (moment) => removeProject(moment, id, isWithTodos)))) throw noProject();
  }

  private async find({ user }: CurrentSession, id: string): Promise<Project> {
    const project = await this.database.repositories.projects.find(user.id, id);
    if (!project) throw noProject();
    return toProject(project);
  }
}

const noProject = () => notHere("project");
