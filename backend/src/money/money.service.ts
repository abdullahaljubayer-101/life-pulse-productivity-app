import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  addDays,
  dayIn,
  firstDayOf,
  firstMoneyDay,
  monthAfter,
  monthOf,
  type Budget,
  type ChangeEntry,
  type Day,
  type Entry,
  type EntryKind,
  type MoneyMonth,
  type MoneyOverview,
  type Month,
  type NewEntry,
  type SetBudget,
} from "@life-pulse/shared";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf, room } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toEntry } from "./entry-answers.ts";

/** With this one, the chart shows half a year. */
const monthsBefore = 5;

/**
 * Every method takes the session, so nobody can ask for the money of somebody else. All sums are in the currency that the
 * person has chosen. Nothing is converted, and entries in another currency are only mentioned.
 */
@Injectable()
export class MoneyService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  /** The numbers of the month that it is now for this person. */
  async overviewOfNow(user: User): Promise<MoneyOverview> {
    const month = monthOf(todayOf(user));
    const { money } = this.database.repositories;
    const [[sums], byCategory, budget] = await Promise.all([
      money.sumsOfMonths(user.id, user.currency, month, month),
      money.spentByCategory(user.id, user.currency, month),
      money.findBudget(user.id, user.currency, month),
    ]);
    const { spent, income } = sums ?? nothing;
    return { month, currency: user.currency, spent, income, budget: budget?.amount ?? null, byCategory };
  }

  async showMonth({ user }: CurrentSession, month: Month): Promise<MoneyMonth> {
    const { id, currency } = user;
    const { money } = this.database.repositories;
    const first = monthAfter(month, -monthsBefore);
    const [sums, byCategory, budget, stored, currencies] = await Promise.all([
      money.sumsOfMonths(id, currency, first, month),
      money.spentByCategory(id, currency, month),
      money.findBudget(id, currency, month),
      money.listOfDays(id, firstDayOf(month), addDays(firstDayOf(monthAfter(month)), -1), currency),
      money.currencies(id),
    ]);
    const months = Array.from({ length: monthsBefore + 1 }, (_, index) => {
      const one = monthAfter(first, index);
      return { month: one, ...nothing, ...sums.find((found) => found.month === one) };
    });
    const { spent, income } = months.at(-1)!;
    return {
      month,
      currency,
      spent,
      income,
      budget: budget?.amount ?? null,
      byCategory,
      entries: stored.map(toEntry),
      months,
      otherCurrencies: currencies.filter((one) => one !== currency),
      hasSamples: stored.some(({ isSample }) => isSample) || (budget?.isSample ?? false),
    };
  }

  async show({ user }: Pick<CurrentSession, "user">, id: string): Promise<Entry> {
    return toEntry((await this.database.repositories.money.find(user.id, id)) ?? noEntry());
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewEntry): Promise<Entry> {
    const { user } = current;
    const { money } = this.database.repositories;
    // The answer to the first try got lost, so the app sends it again.
    if (await money.find(user.id, id)) return this.change(current, id, input);
    await this.limiter.take(newThingsOf(user), user.id);
    if ((await money.count(user.id)) >= room.entries) {
      throw new AppError("not_allowed", `There is room for ${room.entries} money entries. Please delete some old ones first.`);
    }
    requireDay(input.day, user);
    await this.requireCategory(user, input.categoryId, input.kind);
    const entry = { id, ownerId: user.id, ...input, createdAt: new Date(), isSample: false, changedAt: null };
    // Both tries can come at the same moment. For an id of somebody else, the change finds nothing.
    return (await money.add([entry])) ? this.show({ user }, id) : this.change(current, id, input);
  }

  async change({ user }: CurrentSession, id: string, input: ChangeEntry): Promise<Entry> {
    await this.limiter.take(limits.changes, user.id);
    const { money } = this.database.repositories;
    const before = (await money.find(user.id, id)) ?? noEntry();
    // An entry keeps its day when only something else changes, also when the time zone is another one now.
    if (input.day !== undefined && input.day !== before.day) requireDay(input.day, user);
    const kind = input.kind ?? before.kind;
    if (input.categoryId) await this.requireCategory(user, input.categoryId, kind);
    // Spending and income have categories of their own.
    const losesCategory = kind !== before.kind && input.categoryId === undefined;
    await money.change(user.id, id, { ...input, ...(losesCategory && { categoryId: null }), changedAt: new Date() });
    return this.show({ user }, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    if (!(await this.database.repositories.money.remove(user.id, id))) throw notHere("entry");
  }

  /** Counts from this month on, until the next month that has one of its own. */
  async setBudget({ user }: CurrentSession, month: Month, { amount, currency }: SetBudget): Promise<Budget> {
    await this.limiter.take(limits.changes, user.id);
    if (month > monthOf(todayOf(user)) || month < monthOf(firstMoneyDay)) {
      throw fieldError("month", "Please choose this month or an earlier one.");
    }
    await this.database.repositories.money.setBudget({ ownerId: user.id, currency, month, amount, isSample: false });
    return { month, amount, currency };
  }

  private async requireCategory({ id }: User, categoryId: string | null, kind: EntryKind): Promise<void> {
    if (categoryId === null) return;
    const category = await this.database.repositories.categories.find(id, categoryId);
    if (category?.kind !== kind) throw fieldError("categoryId", "Please choose from the list.");
  }
}

const nothing = { spent: 0, income: 0 };
const todayOf = ({ timeZone }: User): Day => dayIn(timeZone, new Date());

function requireDay(day: Day, user: User): void {
  if (day > todayOf(user)) throw fieldError("day", "Please choose today or an earlier day.");
  if (day < firstMoneyDay) throw fieldError("day", "This is too long ago.");
}

const noEntry = (): never => {
  throw notHere("entry");
};
