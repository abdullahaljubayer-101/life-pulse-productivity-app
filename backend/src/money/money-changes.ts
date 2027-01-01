import { newestParts, requireBudgetMonth, requireEntryDay, requireRoomForEntry, type ChangeEntry, type EntryKind, type Month, type NewEntry, type SetBudget } from "@life-pulse/shared";
import { fieldError } from "../common/errors/app-error.ts";
import { touchedParts, type Moment } from "../changes/moment.ts";

// Each function is `false` when the entry is not here any more, and has then done nothing.

/** `false` when the id is taken. */
export async function addEntry(moment: Moment, id: string, input: Omit<NewEntry, "id">): Promise<boolean> {
  const { own, user, at, today, countNewThing } = moment;
  if (await own.money.find(user.id, id)) return false;
  await countNewThing();
  requireRoomForEntry(await own.money.count(user.id));
  requireEntryDay(input.day, today);
  const categoryId = await categoryFor(moment, input.categoryId, input.kind);
  return own.money.add([{ id, ownerId: user.id, ...input, categoryId, createdAt: at, isSample: false, changedAt: null, fieldTimes: {} }]);
}

export async function changeEntry(moment: Moment, id: string, input: ChangeEntry): Promise<boolean> {
  const { own, user, at, today } = moment;
  const before = await own.money.find(user.id, id);
  if (!before) return false;
  const touched = touchedParts(moment, { ...before }, input);
  // Spending and income have categories of their own. So with another kind, the old category is a choice too, and a wrong one.
  if (touched.kind !== undefined && input.categoryId !== undefined) touched.categoryId = input.categoryId;
  const { change, times } = newestParts(before.fieldTimes, touched, at.toISOString());
  // An entry keeps its day when only something else changes, also when the time zone is another one now.
  if (change.day !== undefined && change.day !== before.day) requireEntryDay(change.day, today);
  const kind = change.kind ?? before.kind;
  const losesCategory = kind !== before.kind && change.categoryId === undefined;
  return own.money.change(user.id, id, {
    ...change,
    ...(losesCategory && { categoryId: null }),
    ...(change.categoryId && { categoryId: await categoryFor(moment, change.categoryId, kind) }),
    changedAt: at,
    fieldTimes: times,
  });
}

export const removeEntry = ({ own, user }: Moment, id: string): Promise<boolean> => own.money.remove(user.id, id);

/** Counts from this month on, until the next month that has one of its own. */
export async function setBudget({ own, user, at, today }: Moment, month: Month, { amount, currency }: SetBudget): Promise<void> {
  requireBudgetMonth(month, today);
  const before = (await own.money.listBudgets(user.id)).find((one) => one.month === month && one.currency === currency);
  if (before?.changedAt && at < before.changedAt) return;
  await own.money.setBudget({ ownerId: user.id, currency, month, amount, isSample: false, changedAt: at });
}

async function categoryFor({ own, user, isLate }: Moment, id: string | null, kind: EntryKind): Promise<string | null> {
  if (id === null || (await own.categories.find(user.id, id))?.kind === kind) return id;
  if (isLate) return null;
  throw fieldError("categoryId", "Please choose from the list.");
}
