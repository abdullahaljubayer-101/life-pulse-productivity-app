import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  addDays,
  dayAfterTap,
  dayIn,
  daysWithNewGoal,
  firstDayToTick,
  missingPastDays,
  requireDayToTick,
  requireRoomForHabit,
  requireRunning,
  type ChangeHabit,
  type Day,
  type Habit,
  type HabitTap,
  type NewHabit,
  type SavedDay,
} from "@life-pulse/shared";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { HabitWithDays } from "../ports/habit-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toHabit } from "./habit-answers.ts";

/** Enough for a request that arrives twice. */
const rememberedTaps = 50;

/** Every method takes the session, so nobody can ask for the habits of somebody else. */
@Injectable()
export class HabitsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  async list({ user }: Pick<CurrentSession, "user">): Promise<Habit[]> {
    const today = todayOf(user);
    const habits = await this.database.repositories.habits.list(user.id, firstDayToTick(today));
    return habits.map((habit) => toHabit(habit, today));
  }

  async show({ user }: Pick<CurrentSession, "user">, id: string): Promise<Habit> {
    const today = todayOf(user);
    const habit = await this.database.repositories.habits.find(user.id, id, firstDayToTick(today));
    return toHabit(habit ?? noHabit(), today);
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewHabit): Promise<Habit> {
    const { user } = current;
    const { habits } = this.database.repositories;
    // The answer to the first try got lost, so the app sends it again.
    if (await habits.find(user.id, id, todayOf(user))) return this.change(current, id, input);
    await this.limiter.take(newThingsOf(user), user.id);
    requireRoomForHabit(await habits.count(user.id));
    const isNew = { round: 1, stoppedAt: null, createdAt: new Date(), isSample: false, changedAt: null, days: [] };
    const isAdded = await habits.add([{ id, ownerId: user.id, ...input, ...isNew }]);
    // Both tries can come at the same moment. For an id of somebody else, the change finds nothing.
    return isAdded ? this.show({ user }, id) : this.change(current, id, input);
  }

  async change({ user }: CurrentSession, id: string, { isStopped, ...input }: ChangeHabit): Promise<Habit> {
    await this.limiter.take(limits.changes, user.id);
    const [now, today] = [new Date(), todayOf(user)];
    await this.changeOne(user, id, async (habit, { habits }) => {
      const hasNewGoal = input.goal !== undefined && input.goal !== habit.goal;
      const startsAgain = isStopped === false && habit.stoppedAt !== null;
      if (hasNewGoal || startsAgain) await habits.saveDays(user.id, id, missingPastDays(habit, habit.days, today).map(untapped));
      if (hasNewGoal) await habits.saveDays(user.id, id, daysWithNewGoal(habit.days, today, input.goal!));
      await habits.change(user.id, id, {
        ...input,
        // A new round is a new streak. The old days stay, and the longest streak too.
        ...(startsAgain && { stoppedAt: null, round: habit.round + 1 }),
        ...(isStopped && habit.stoppedAt === null && { stoppedAt: now }),
        changedAt: now,
      });
    });
    return this.show({ user }, id);
  }

  async tap({ user }: CurrentSession, id: string, tap: HabitTap): Promise<Habit> {
    await this.limiter.take(limits.changes, user.id);
    const [now, today] = [new Date(), todayOf(user)];
    requireDayToTick(tap.day, today);
    await this.changeOne(user, id, async (habit, { habits }) => {
      requireRunning(habit.stoppedAt?.toISOString() ?? null, now.toISOString());
      const before = habit.days.find(({ day }) => day === tap.day);
      const tapIds = before?.tapIds ?? [];
      if ("add" in tap && tapIds.includes(tap.tapId)) return;
      const after = dayAfterTap(habit, before, tap, today);
      await habits.saveDays(user.id, id, [{ ...after, tapIds: "add" in tap ? [...tapIds, tap.tapId].slice(-rememberedTaps) : tapIds }]);
      await habits.change(user.id, id, { changedAt: now });
    });
    return this.show({ user }, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    if (!(await this.database.repositories.habits.remove(user.id, id))) throw notHere("habit");
  }

  /** Two requests for the same habit come one after the other, so every tap is counted. */
  private changeOne(user: User, id: string, work: (habit: HabitWithDays, own: Repositories) => Promise<void>): Promise<void> {
    const since = addDays(firstDayToTick(todayOf(user)), -1);
    return this.database.transaction(async (own) => work((await own.habits.findToChange(user.id, id, since)) ?? noHabit(), own));
  }
}

const todayOf = ({ timeZone }: User): Day => dayIn(timeZone, new Date());
const untapped = (day: SavedDay) => ({ ...day, tapIds: [] });
const noHabit = (): never => {
  throw notHere("habit");
};
