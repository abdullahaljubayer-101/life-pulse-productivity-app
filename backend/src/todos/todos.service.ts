import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  changeDue,
  changeSteps,
  dayIn,
  momentOf,
  nextIdOf,
  nextTodoOf,
  noDate,
  requireRoomForTodo,
  type ChangeTodo,
  type NewTodo,
  type Todo,
} from "@life-pulse/shared";
import { fieldError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { StoredTodo, TodoWithNames } from "../ports/todo-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "./todo-answers.ts";

/** Every method takes the session, so nobody can ask for the to-dos of somebody else. */
@Injectable()
export class TodosService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  /** All open ones, and those that were finished today. */
  async list({ user }: CurrentSession): Promise<Todo[]> {
    const today = dayIn(user.timeZone, new Date());
    const todos = await this.database.repositories.todos.listCurrent(user.id, momentOf(today, "00:00", user.timeZone));
    return todos.map(toTodo);
  }

  async show({ user }: Pick<CurrentSession, "user">, id: string): Promise<Todo> {
    return toTodo((await this.database.repositories.todos.find(user.id, id)) ?? noTodo());
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewTodo): Promise<Todo> {
    const { user } = current;
    const { todos } = this.database.repositories;
    // The answer to the first try got lost, so the app sends it again.
    if (await todos.find(user.id, id)) return this.change(current, id, input);
    await this.limiter.take(newThingsOf(user), user.id);
    requireRoomForTodo(await todos.count(user.id));
    await this.requireOwn(user, input);

    const { title, notes, priority, categoryId, projectId } = input;
    const todo: StoredTodo = {
      id,
      ownerId: user.id,
      title,
      notes,
      priority,
      categoryId,
      projectId,
      ...changeDue(noDate, input),
      steps: changeSteps([], input.steps, randomId),
      completedAt: null,
      createdAt: new Date(),
      isSample: false,
      changedAt: null,
      followsId: null,
    };
    // Both tries can come at the same moment. For an id of somebody else, the change finds nothing.
    return (await todos.add([todo])) ? this.show({ user }, id) : this.change(current, id, input);
  }

  async change({ user }: CurrentSession, id: string, input: ChangeTodo): Promise<Todo> {
    await this.limiter.take(limits.changes, user.id);
    await this.requireOwn(user, input);
    await this.changeOne(user, id, async (todo, { todos }) => {
      const { title, notes, priority, categoryId, projectId, steps } = input;
      await todos.change(user.id, id, {
        ...(title !== undefined && { title }),
        ...(notes !== undefined && { notes }),
        ...(priority !== undefined && { priority }),
        ...(categoryId !== undefined && { categoryId }),
        ...(projectId !== undefined && { projectId }),
        ...changeDue(todo, input),
        ...(steps && { steps: changeSteps(todo.steps, steps, randomId) }),
        changedAt: new Date(),
      });
    });
    return this.show({ user }, id);
  }

  async changeStep({ user }: CurrentSession, id: string, stepId: string, isDone: boolean): Promise<Todo> {
    await this.limiter.take(limits.changes, user.id);
    await this.changeOne(user, id, async ({ steps }, { todos }) => {
      if (!steps.some((step) => step.id === stepId)) throw notHere("step");
      const changed = steps.map((step) => (step.id === stepId ? { ...step, isDone } : step));
      await todos.change(user.id, id, { steps: changed, changedAt: new Date() });
    });
    return this.show({ user }, id);
  }

  /** Ticks it off. One that repeats comes again in the same step, so it can never be lost in between. */
  async finish({ user }: CurrentSession, id: string): Promise<Todo> {
    await this.limiter.take(limits.changes, user.id);
    const before = (await this.database.repositories.todos.find(user.id, id)) ?? noTodo();
    // Counted before the transaction, because the limiter needs the database too.
    if (before.repeat && before.completedAt === null) await this.limiter.take(newThingsOf(user), user.id);

    await this.changeOne(user, id, async (todo, { todos }) => {
      if (todo.completedAt) return;
      const now = new Date();
      await todos.change(user.id, id, { completedAt: now, changedAt: now });
      const next = nextTodoOf(todo, dayIn(user.timeZone, now));
      if (!next) return;
      const follower = { ...todo, ...next, completedAt: null, createdAt: now, changedAt: null };
      while (!(await todos.add([follower]))) follower.id = nextIdOf(follower.id);
    });
    return this.show({ user }, id);
  }

  /** Takes the tick back. */
  async reopen({ user }: CurrentSession, id: string): Promise<Todo> {
    await this.limiter.take(limits.changes, user.id);
    await this.changeOne(user, id, async (todo, { todos }) => {
      if (!todo.completedAt) return;
      const now = new Date();
      const next = await todos.findFollower(user.id, id);
      const isUntouched = next?.changedAt === null && next.completedAt === null;
      if (next && isUntouched) await todos.remove(user.id, next.id);
      // The next one is in use already, and goes on repeating. If this one did too, everything would come twice.
      if (next && !isUntouched) await todos.change(user.id, next.id, { followsId: null });
      const staysSingle = next !== null && !isUntouched;
      await todos.change(user.id, id, { completedAt: null, changedAt: now, ...(staysSingle && { repeat: null }) });
    });
    return this.show({ user }, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    if (!(await this.database.repositories.todos.remove(user.id, id))) throw noTodoError();
  }

  /** Two requests for the same to-do come one after the other, so none of them works with something old. */
  private changeOne(user: User, id: string, work: (todo: TodoWithNames, own: Repositories) => Promise<void>): Promise<void> {
    return this.database.transaction(async (own) => work((await own.todos.findToChange(user.id, id)) ?? noTodo(), own));
  }

  /** The database only knows that a project exists. That it belongs to this person is checked here. */
  private async requireOwn({ id }: User, { projectId, categoryId }: Pick<ChangeTodo, "projectId" | "categoryId">): Promise<void> {
    const { projects, categories } = this.database.repositories;
    if (projectId && !(await projects.find(id, projectId))) throw fieldError("projectId", "This project is not here any more.");
    if (categoryId && (await categories.find(id, categoryId))?.kind !== "todo") throw fieldError("categoryId", "This category is not here any more.");
  }
}

const noTodoError = () => notHere("to-do");
function noTodo(): never {
  throw noTodoError();
}

/** An id that the app has sent but the to-do does not know is not taken over. */
const randomId = () => randomUUID();
