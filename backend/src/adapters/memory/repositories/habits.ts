import { addDays, isReached } from "@life-pulse/shared";
import type { HabitRepository, HabitWithDays, StoredHabit, StoredHabitDay } from "../../../ports/habit-repository.ts";
import { changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryHabitRepository(run: RunStep): HabitRepository {
  const list = (store: Store, ownerId: string, isWanted: (habit: StoredHabit) => boolean = () => true) =>
    [...store.habits.values()]
      .filter((habit) => habit.ownerId === ownerId && isWanted(habit))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  const daysOf = (store: Store, id: string) =>
    [...store.habitDays.values()].filter(({ habitId }) => habitId === id).sort((a, b) => (a.day < b.day ? -1 : 1));
  const find = (ownerId: string, id: string, since: string) =>
    run((store) => list(store, ownerId, (habit) => habit.id === id).map((habit) => withDays(habit, daysOf(store, id), since))[0] ?? null);

  return {
    add: (added) =>
      run(({ habits, habitDays }) => {
        const isNew = added.filter(({ id }) => !habits.has(id));
        for (const { days, ...habit } of isNew) {
          habits.set(habit.id, { ...habit });
          for (const day of days) habitDays.set(`${habit.id} ${day.day}`, structuredClone({ ...day, habitId: habit.id }));
        }
        return isNew.length === added.length;
      }),

    find,
    findToChange: find,

    list: (ownerId, since) => run((store) => list(store, ownerId).map((habit) => withDays(habit, daysOf(store, habit.id), since))),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "habits", ownerId, changed)),
    listChangedDays: (ownerId, changed) => run((store) => changedRows(store, "habitDays", ownerId, changed)),
    listOfDays: (ownerId, from, to) =>
      run((store) =>
        list(store, ownerId).map((habit) => ({
          ...habit,
          days: daysOf(store, habit.id)
            .filter(({ day, count }) => day >= from && day <= to && count > 0)
            .map(({ day, count, goal }) => ({ day, count, goal })),
        })),
      ),
    search: (ownerId, text, since, limit) =>
      run((store) =>
        list(store, ownerId, ({ name }) => name.toLowerCase().includes(text.toLowerCase()))
          .sort((a, b) => Number(a.stoppedAt !== null) - Number(b.stoppedAt !== null) || b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit)
          .map((habit) => withDays(habit, daysOf(store, habit.id), since)),
      ),
    count: (ownerId) => run((store) => list(store, ownerId).length),

    change: (ownerId, id, change) =>
      run(({ habits }) => {
        const habit = habits.get(id);
        if (habit?.ownerId !== ownerId) return false;
        habits.set(id, { ...habit, ...change });
        return true;
      }),

    saveDays: (ownerId, id, days) =>
      run(({ habits, habitDays }) => {
        if (habits.get(id)?.ownerId !== ownerId) return;
        for (const day of days) habitDays.set(`${id} ${day.day}`, structuredClone({ ...day, habitId: id }));
      }),

    remove: (ownerId, id) =>
      run((store) => {
        if (store.habits.get(id)?.ownerId !== ownerId) return false;
        removeHabit(store, id);
        return true;
      }),

    countSamples: (ownerId) =>
      run((store) => {
        const samples = list(store, ownerId, ({ isSample }) => isSample);
        return { all: samples.length, changed: samples.filter(({ changedAt }) => changedAt !== null).length };
      }),
    removeSamples: (ownerId) =>
      run((store) => {
        for (const { id } of list(store, ownerId, ({ isSample }) => isSample)) removeHabit(store, id);
      }),
  };
}

function removeHabit({ habits, habitDays }: Store, id: string): void {
  habits.delete(id);
  for (const [key, { habitId }] of habitDays) if (habitId === id) habitDays.delete(key);
}

function withDays(habit: StoredHabit, days: (StoredHabitDay & { habitId: string })[], since: string): HabitWithDays {
  return {
    ...habit,
    days: days.filter(({ day }) => day >= since).map(({ day, count, goal, round, tapIds, tickedAt }) => ({ day, count, goal, round, tapIds: [...tapIds], tickedAt })),
    ...streaksOf(habit, days, since),
  };
}

/** `days` are sorted. Postgres does the same in one question, see its repository. */
function streaksOf(habit: StoredHabit, days: StoredHabitDay[], since: string) {
  let [longestStreak, streakBefore] = [0, 0];
  for (const oneRound of Map.groupBy(days.filter(isReached), ({ round }) => round).values()) {
    let length = 0;
    oneRound.forEach(({ day, round }, index) => {
      length = index > 0 && addDays(oneRound[index - 1]!.day, 1) === day ? length + 1 : 1;
      longestStreak = Math.max(longestStreak, length);
      if (round === habit.round && day === addDays(since, -1)) streakBefore = length;
    });
  }
  return { longestStreak, streakBefore };
}
