import type { Day } from "./days.ts";
import { amountInput, kindNames, noCategory, readAmount } from "./money-rules.ts";
import { entryKinds, type Entry, type EntryKind, type NewEntry } from "./money.ts";
import type { Currency } from "./preferences.ts";
import type { MoneyCategory } from "./todo.ts";

/** What stands in the inputs. An empty text means that nothing is chosen. */
export interface EntryForm {
  kind: EntryKind;
  amount: string;
  note: string;
  categoryId: string;
  day: Day;
  time: string;
}

export const emptyEntryForm = (today: Day): EntryForm => ({ kind: "spending", amount: "", note: "", categoryId: "", day: today, time: "" });

export const entryFormOf = ({ kind, amount, note, category, day, time }: Entry): EntryForm => ({
  kind,
  amount: amountInput(amount),
  note,
  categoryId: category?.id ?? "",
  day,
  time: time ?? "",
});

/** Income and spending have categories of their own, so another kind needs a new choice. */
export function changeEntryForm(before: EntryForm, change: Partial<EntryForm>): EntryForm {
  const isOtherKind = change.kind !== undefined && change.kind !== before.kind;
  return { ...before, ...change, ...(isOtherKind && { categoryId: "" }) };
}

/** What the API gets. Something that is no amount becomes one that the schema refuses. */
export const entryInputOf = (form: EntryForm, currency: Currency): NewEntry => ({
  kind: form.kind,
  amount: readAmount(form.amount) ?? NaN,
  currency,
  note: form.note,
  categoryId: form.categoryId || null,
  day: form.day,
  time: form.time || null,
});

export const kindOptions = entryKinds.map((value) => ({ value, name: kindNames[value] }));
export const moneyCategoryOptions = (categories: MoneyCategory[], kind: EntryKind) => [
  { value: "", name: noCategory },
  ...categories.filter((one) => one.kind === kind).map(({ id, name }) => ({ value: id, name })),
];
