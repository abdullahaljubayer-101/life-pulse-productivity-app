import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { dayIn, firstDayToTick, type ChangeHabit, type Day, type Habit, type HabitTap, type NewHabit } from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toHabit } from "./habit-answers.ts";
import { addHabit, changeHabit, removeHabit, tapHabit } from "./habit-changes.ts";

/** Every method takes the session, so nobody can ask for the habits of somebody else. */
@Injectable()
export class HabitsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
  ) {}

  async list({ user }: Pick<CurrentSession, "user">): Promise<Habit[]> {
    const today = todayOf(user);
    const habits = await this.database.repositories.habits.list(user.id, firstDayToTick(today));
    return habits.map((habit) => toHabit(habit, today));
  }

  async show({ user }: Pick<CurrentSession, "user">, id: string): Promise<Habit> {
    const today = todayOf(user);
    const habit = await this.database.repositories.habits.find(user.id, id, firstDayToTick(today));
    if (!habit) throw noHabit();
    return toHabit(habit, today);
  }

  async add(current: CurrentSession, { id = randomUUID(), ...input }: NewHabit): Promise<Habit> {
    // The id is there when the answer to the first try got lost, so the app sends it again.
    await this.changes.now(current.user, {}, async (moment) => (await addHabit(moment, id, input)) || changeHabit(moment, id, input));
    return this.show(current, id);
  }

  async change(current: CurrentSession, id: string, input: ChangeHabit): Promise<Habit> {
    await this.changes.now(current.user, {}, (moment) => changeHabit(moment, id, input));
    return this.show(current, id);
  }

  async tap(current: CurrentSession, id: string, tap: HabitTap): Promise<Habit> {
    await this.changes.now(current.user, {}, (moment) => tapHabit(moment, id, tap));
    return this.show(current, id);
  }

  async remove({ user }: CurrentSession, id: string): Promise<void> {
    if (!(await this.changes.now(user, {}, (moment) => removeHabit(moment, id)))) throw noHabit();
  }
}

const todayOf = ({ timeZone }: User): Day => dayIn(timeZone, new Date());
const noHabit = () => notHere("habit");
