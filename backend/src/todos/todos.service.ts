import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { dayIn, momentOf, type ChangeTodo, type NewTodo, type Todo } from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "./todo-answers.ts";
import { addTodo, changeTodo, removeTodo, tickStep, tickTodo } from "./todo-changes.ts";

/** Every method takes the session, so nobody can ask for the to-dos of somebody else. */
@Injectable()
export class TodosService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
  ) {}

  /** All open ones, and those that were finished today. */
  async list({ user }: CurrentSession): Promise<Todo[]> {
    const today = dayIn(user.timeZone, new Date());
    const todos = await this.database.repositories.todos.listCurrent(user.id, momentOf(today, "00:00", user.timeZone));
    return todos.map(toTodo);
  }

  async show({ user }: Pick<CurrentSession, "user">, id: string): Promise<Todo> {
    const todo = await this.database.repositories.todos.find(user.id, id);
    if (!todo) throw noTodo();
    return toTodo(todo);
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewTodo): Promise<Todo> {
    // The id is there when the answer to the first try got lost, so the app sends it again.
    await this.changes.now(current.user, async (moment) => (await addTodo(moment, id, input)) || changeTodo(moment, id, input));
    return this.show(current, id);
  }

  async change(current: CurrentSession, id: string, input: ChangeTodo): Promise<Todo> {
    await this.changes.now(current.user, (moment) => changeTodo(moment, id, input));
    return this.show(current, id);
  }

  async changeStep(current: CurrentSession, id: string, stepId: string, isDone: boolean): Promise<Todo> {
    const isSaved = await this.changes.now(current.user, (moment) => tickStep(moment, id, stepId, isDone));
    const todo = await this.show(current, id);
    if (!isSaved) throw notHere("step");
    return todo;
  }

  async tick(current: CurrentSession, id: string, isDone: boolean): Promise<Todo> {
    await this.changes.now(current.user, (moment) => tickTodo(moment, id, isDone));
    return this.show(current, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    if (!(await this.changes.now(user, (moment) => removeTodo(moment, id)))) throw noTodo();
  }
}

const noTodo = () => notHere("to-do");
