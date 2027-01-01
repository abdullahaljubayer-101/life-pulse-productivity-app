import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  addDays,
  dayIn,
  firstDayOf,
  monthAfter,
  monthOf,
  monthsBefore,
  type Budget,
  type ChangeEntry,
  type Day,
  type Entry,
  type MoneyMonth,
  type MoneyOverview,
  type Month,
  type NewEntry,
  type SetBudget,
} from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toEntry } from "./entry-answers.ts";
import { addEntry, changeEntry, removeEntry, setBudget } from "./money-changes.ts";

/**
 * Every method takes the session, so nobody can ask for the money of somebody else. All sums are in the currency that the
 * person has chosen. Nothing is converted, and entries in another currency are only mentioned.
 */
@Injectable()
export class MoneyService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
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
    const entry = await this.database.repositories.money.find(user.id, id);
    if (!entry) throw noEntry();
    return toEntry(entry);
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewEntry): Promise<Entry> {
    // The id is there when the answer to the first try got lost, so the app sends it again.
    await this.changes.now(current.user, {}, async (moment) => (await addEntry(moment, id, input)) || changeEntry(moment, id, input));
    return this.show(current, id);
  }

  async change(current: CurrentSession, id: string, input: ChangeEntry): Promise<Entry> {
    await this.changes.now(current.user, {}, (moment) => changeEntry(moment, id, input));
    return this.show(current, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    if (!(await this.changes.now(user, {}, (moment) => removeEntry(moment, id)))) throw noEntry();
  }

  async setBudget({ user }: CurrentSession, month: Month, input: SetBudget): Promise<Budget> {
    await this.changes.now(user, {}, (moment) => setBudget(moment, month, input));
    return { month, ...input };
  }
}

const nothing = { spent: 0, income: 0 };
const todayOf = ({ timeZone }: User): Day => dayIn(timeZone, new Date());
const noEntry = () => notHere("entry");
