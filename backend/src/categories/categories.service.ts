import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { byName, type Categories, type Category, type NewCategory } from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { addCategory, removeCategory, renameCategory } from "./category-changes.ts";

/** Every method takes the session, so nobody can ask for the categories of somebody else. */
@Injectable()
export class CategoriesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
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

  async add({ user }: CurrentSession, { id = randomUUID(), ...input }: NewCategory): Promise<Category> {
    await this.changes.now(user, async (moment) => {
      // The id is there when the answer to the first try got lost, so the app sends it again.
      const isSaved = (await addCategory(moment, id, input)) || (await renameCategory(moment, id, input.name));
      if (!isSaved) throw noCategory();
    });
    return { id, name: input.name };
  }

  async rename({ user }: CurrentSession, id: string, name: string): Promise<Category> {
    if (!(await this.changes.now(user, (moment) => renameCategory(moment, id, name)))) throw noCategory();
    return { id, name };
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    if (!(await this.changes.now(user, (moment) => removeCategory(moment, id)))) throw noCategory();
  }
}

const noCategory = () => notHere("category");
