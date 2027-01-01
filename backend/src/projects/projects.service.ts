import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { ChangeProject, NewProject, Project, Todo } from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { visibleOwners } from "../changes/moment.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";
import { toProject } from "./project-answers.ts";
import { addProject, changeProject, removeProject, shareProject, stopSharing } from "./project-changes.ts";

/** Every method takes the session, so nobody can ask for the projects of somebody else. */
@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
  ) {}

  /** The own ones, and those of all own groups. */
  async list({ user }: CurrentSession): Promise<Project[]> {
    const viewer = await this.viewer(user);
    return (await this.database.repositories.projects.list(visibleOwners(viewer))).map(toProject(viewer));
  }

  /** The project with all its to-dos. */
  async show(current: CurrentSession, id: string): Promise<{ project: Project; todos: Todo[] }> {
    const project = await this.find(current, id);
    const todos = await this.database.repositories.todos.listOfProject(project.group?.id ?? current.user.id, id);
    return { project, todos: todos.map(toTodo(await this.viewer(current.user))) };
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewProject): Promise<Project> {
    // The id is there when the answer to the first try got lost, so the app sends it again.
    await this.changes.now(current.user, { projectId: id, groupId: input.groupId }, async (moment) => (await addProject(moment, id, input)) || changeProject(moment, id, input));
    return this.find(current, id);
  }

  async change(current: CurrentSession, id: string, input: ChangeProject): Promise<Project> {
    await this.changes.now(current.user, { projectId: id }, (moment) => changeProject(moment, id, input));
    return this.find(current, id);
  }

  async remove({ user }: CurrentSession, id: string, isWithTodos: boolean): Promise<void> {
    if (!(await this.changes.now(user, { projectId: id }, (moment) => removeProject(moment, id, isWithTodos)))) throw noProject();
  }

  async share(current: CurrentSession, id: string, groupId: string): Promise<Project> {
    if (!(await this.changes.now(current.user, { projectId: id, groupId }, (moment) => shareProject(moment, id, groupId)))) throw noProject();
    return this.find(current, id);
  }

  /** `null` when the owner of the group has given back the project of somebody else. */
  async stopSharing(current: CurrentSession, id: string): Promise<Project | null> {
    if (!(await this.changes.now(current.user, { projectId: id }, (moment) => stopSharing(moment, id)))) throw noProject();
    const viewer = await this.viewer(current.user);
    const project = await this.database.repositories.projects.find(current.user.id, id);
    return project && toProject(viewer)(project);
  }

  private async viewer(user: User) {
    return { user, groups: await this.database.repositories.groups.listOwn(user.id) };
  }

  private async find({ user }: CurrentSession, id: string): Promise<Project> {
    const viewer = await this.viewer(user);
    const project = await this.database.repositories.projects.findIn(visibleOwners(viewer), id);
    if (!project) throw noProject();
    return toProject(viewer)(project);
  }
}

const noProject = () => notHere("project");
