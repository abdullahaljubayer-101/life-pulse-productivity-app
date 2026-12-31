import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Categories, Category, NewCategory } from "@life-pulse/shared";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf, room } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const nameIsTaken = () => fieldError("name", "You have a category with this name already.");

/** Every method takes the session, so nobody can ask for the categories of somebody else. */
@Injectable()
export class CategoriesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  async list({ user }: CurrentSession): Promise<Categories> {
    const all = await this.database.repositories.categories.list(user.id);
    const answer: Categories = { categories: [], money: [] };
    for (const { id, name, kind } of all.sort((a, b) => byName.compare(a.name, b.name))) {
      if (kind === "todo") answer.categories.push({ id, name });
      else answer.money.push({ id, name, kind });
    }
    return answer;
  }

  async add(current: CurrentSession, { id = randomUUID(), name, kind }: NewCategory): Promise<Category> {
    const { user } = current;
    const { categories } = this.database.repositories;
    // The answer to the first try got lost, so the app sends it again.
    if (await categories.find(user.id, id)) return this.rename(current, id, name);
    await this.limiter.take(newThingsOf(user), user.id);
    const isForTodos = kind === "todo";
    const sameList = (await categories.list(user.id)).filter((one) => (one.kind === "todo") === isForTodos);
    if (sameList.length >= room.categories) {
      const what = isForTodos ? "categories" : "money categories";
      throw new AppError("not_allowed", `There is room for ${room.categories} ${what}. Please delete some first.`);
    }
    const category = { id, ownerId: user.id, kind, name, createdAt: new Date() };
    await categories.add([category]);
    // The database leaves out a name that is there already, also when two requests come at the same moment.
    if (!(await categories.find(user.id, id))) throw nameIsTaken();
    return { id, name };
  }

  async rename({ user }: CurrentSession, id: string, name: string): Promise<Category> {
    await this.limiter.take(limits.changes, user.id);
    const { categories } = this.database.repositories;
    if (!(await categories.find(user.id, id))) throw notHere("category");
    if (!(await categories.rename(user.id, id, name))) throw nameIsTaken();
    return { id, name };
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    if (!(await this.database.repositories.categories.remove(user.id, id))) throw notHere("category");
  }
}
