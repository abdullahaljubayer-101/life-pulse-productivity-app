import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Category } from "@life-pulse/shared";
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

  async list({ user }: CurrentSession): Promise<Category[]> {
    const categories = await this.database.repositories.categories.list(user.id);
    return categories.map(({ id, name }) => ({ id, name })).sort((a, b) => byName.compare(a.name, b.name));
  }

  async add({ user }: CurrentSession, name: string): Promise<Category> {
    await this.limiter.take(newThingsOf(user), user.id);
    const { categories } = this.database.repositories;
    if ((await categories.list(user.id)).length >= room.categories) {
      throw new AppError("not_allowed", `There is room for ${room.categories} categories. Please delete some first.`);
    }
    const category = { id: randomUUID(), ownerId: user.id, name, createdAt: new Date() };
    await categories.add([category]);
    // The database leaves out a name that is there already, also when two requests come at the same moment.
    if (!(await categories.find(user.id, category.id))) throw nameIsTaken();
    return { id: category.id, name };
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
