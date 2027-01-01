import {
  addDays,
  dayAfterTap,
  daysWithNewGoal,
  firstDayToTick,
  missingPastDays,
  newestParts,
  requireDayToTick,
  requireRoomForHabit,
  requireRunning,
  type ChangeHabit,
  type HabitTap,
  type NewHabit,
} from "@life-pulse/shared";
import { touchedParts, type Moment } from "../changes/moment.ts";
import type { HabitWithDays } from "../ports/habit-repository.ts";

// Each function is `false` when the habit is not here any more, and has then done nothing.

/** Enough for a request that arrives twice. */
const rememberedTaps = 50;

/** `false` when the id is taken. */
export async function addHabit({ own, user, at, today, countNewThing }: Moment, id: string, input: Omit<NewHabit, "id">): Promise<boolean> {
  if (await own.habits.find(user.id, id, today)) return false;
  await countNewThing();
  requireRoomForHabit(await own.habits.count(user.id));
  const isNew = { round: 1, stoppedAt: null, createdAt: at, isSample: false, changedAt: null, fieldTimes: {}, days: [] };
  return own.habits.add([{ id, ownerId: user.id, ...input, ...isNew }]);
}

export async function changeHabit(moment: Moment, id: string, input: ChangeHabit): Promise<boolean> {
  const { own, user, at, today } = moment;
  const habit = await findToChange(moment, id);
  if (!habit) return false;
  const { change, times } = newestParts(habit.fieldTimes, touchedParts(moment, { ...habit, isStopped: habit.stoppedAt !== null }, input), at.toISOString());
  const { isStopped, ...parts } = change;
  const hasNewGoal = parts.goal !== undefined && parts.goal !== habit.goal;
  const startsAgain = isStopped === false && habit.stoppedAt !== null;
  if (hasNewGoal || startsAgain) {
    const missing = missingPastDays(habit, habit.days, today);
    await own.habits.saveDays(user.id, id, missing.map((day) => ({ ...day, tapIds: [], tickedAt: null })));
  }
  if (hasNewGoal) await own.habits.saveDays(user.id, id, daysWithNewGoal(habit.days, today, parts.goal!));
  return own.habits.change(user.id, id, {
    ...parts,
    // A new round is a new streak. The old days stay, and the longest streak too.
    ...(startsAgain && { stoppedAt: null, round: habit.round + 1 }),
    ...(isStopped && habit.stoppedAt === null && { stoppedAt: at }),
    changedAt: at,
    fieldTimes: times,
  });
}

export async function tapHabit(moment: Moment, id: string, tap: HabitTap): Promise<boolean> {
  const { own, user, at, today } = moment;
  requireDayToTick(tap.day, today);
  const habit = await findToChange(moment, id);
  if (!habit) return false;
  requireRunning(habit.stoppedAt?.toISOString() ?? null, at.toISOString());

  const before = habit.days.find(({ day }) => day === tap.day);
  let tapIds = before?.tapIds ?? [];
  let tickedAt = before?.tickedAt ?? null;
  if ("add" in tap) {
    if (tapIds.includes(tap.tapId)) return true;
    tapIds = [...tapIds, tap.tapId].slice(-rememberedTaps);
  } else {
    // Somebody has said something else about this day later. Every single tap counts, but of these only the newest.
    if (tickedAt !== null && at < tickedAt) return true;
    tickedAt = at;
  }
  // It was started again after this tap, so the tap belongs to the streak from before.
  const isOfLastRound = habit.stoppedAt === null && at.toISOString() < (habit.fieldTimes.isStopped ?? "");
  const round = isOfLastRound ? habit.round - 1 : habit.round;
  await own.habits.saveDays(user.id, id, [{ ...dayAfterTap({ goal: habit.goal, round }, before, tap, today), tapIds, tickedAt }]);
  return own.habits.change(user.id, id, { changedAt: at });
}

export const removeHabit = ({ own, user }: Moment, id: string): Promise<boolean> => own.habits.remove(user.id, id);

const findToChange = ({ own, user, today }: Moment, id: string): Promise<HabitWithDays | null> =>
  own.habits.findToChange(user.id, id, addDays(firstDayToTick(today), -1));
