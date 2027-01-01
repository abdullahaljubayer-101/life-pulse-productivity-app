import { Inject, Injectable } from "@nestjs/common";
import { dayIn } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { LiveService } from "../live/live.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { countedFor, limits, newThingsOf } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { visibleOwners, type Moment } from "./moment.ts";

/** What a change is about. Empty for everything that is never shared, like habits and money. */
export interface About {
  todoId?: string;
  /** Also the project that a to-do goes to. */
  projectId?: string | null | undefined;
  /** The group that gets something. */
  groupId?: string | null | undefined;
}
type When = Pick<Moment, "at" | "isLate"> & { timeZone: string };

/** Somebody has shared it, or stopped sharing it, a moment ago. */
const isSomewhereElse = new Error("It has another owner now");

@Injectable()
export class Changes {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly live: LiveService,
  ) {}

  /** Something that a person changes right now, in the web app or in an older phone app. */
  async now<T>(user: User, about: About, work: (moment: Moment) => Promise<T>): Promise<T> {
    await this.limiter.take(limits.changes, user.id);
    return this.at(user, { at: new Date(), timeZone: user.timeZone, isLate: false }, about, work);
  }

  /** Runs completely or not at all. */
  async at<T>(user: User, when: When, about: About, work: (moment: Moment) => Promise<T>): Promise<T> {
    for (let tries = 0; tries < 3; tries++) {
      try {
        return await this.try(user, when, about, work);
      } catch (error) {
        if (error !== isSomewhereElse) throw error;
      }
    }
    throw new AppError("unavailable", "Other people are changing this right now. Please try again.");
  }

  /** First finds out who has to wait for whom, then waits, and then looks if it is still so. */
  private async try<T>(user: User, { at, timeZone, isLate }: When, about: About, work: (moment: Moment) => Promise<T>): Promise<T> {
    const { ownerId, turns, groups: seen } = await findOwner(this.database.repositories, user, about);
    const [first = user.id, ...others] = turns;
    const news = new Set<string>();
    const result = await this.database.change(first, async (own) => {
      for (const id of others) await own.sync.takeTurn(id);
      // Without a group, nobody else can have changed this in between.
      const { groups, ...now } = seen.length === 0 ? { groups: seen, turns } : await findOwner(own, user, about);
      if (now.turns.join() !== turns.join()) throw isSomewhereElse;
      // The chat shows some to-dos as cards. This comes first, because afterwards a deleted one cannot be found any more.
      const touched = this.live.isSetUp ? groups.filter(({ id }) => turns.includes(id)) : [];
      const before = await Promise.all(touched.map(({ id }) => own.messages.stateOf(id)));
      const cards = about.todoId ? { todoId: about.todoId } : about.projectId ? { projectId: about.projectId } : null;
      if (cards) for (const { id } of groups.filter((group) => turns.includes(group.id))) await own.messages.touchCards(id, cards);
      const countNewThing = () => this.limiter.takeIn(own, newThingsOf(user), countedFor(user));
      const done = await work({ own, user, ownerId, groups, at, today: dayIn(timeZone, at), isLate, countNewThing });
      for (const [place, { id }] of touched.entries()) if ((await own.messages.stateOf(id)).change > before[place]!.change) news.add(id);
      return done;
    });
    for (const groupId of news) this.live.tellNews({ user }, groupId);
    return result;
  }
}

/** `turns` are all owners that the change touches. Groups are first, so two requests never wait for each other. */
async function findOwner(own: Repositories, user: User, { todoId, projectId, groupId }: About): Promise<{ ownerId: string; turns: string[]; groups: OwnGroup[] }> {
  const isNeverShared = !todoId && !projectId && !groupId;
  const groups = isNeverShared ? [] : await own.groups.listOwn(user.id);
  if (groups.length === 0) return { ownerId: user.id, turns: [user.id], groups };
  const visible = visibleOwners({ user, groups });
  const todo = todoId ? await own.todos.findIn(visible, todoId) : null;
  const project = projectId ? await own.projects.findIn(visible, projectId) : null;
  const group = groups.find(({ id }) => id === groupId);
  // A new to-do goes where its project is. Everything else that is not there belongs to the person.
  const ownerId = todo?.ownerId ?? project?.ownerId ?? user.id;
  const touched = new Set([ownerId, project?.ownerId ?? ownerId, group?.id ?? ownerId]);
  const isOwnToo = touched.delete(user.id);
  return { ownerId, turns: [...[...touched].sort(), ...(isOwnToo ? [user.id] : [])], groups };
}
