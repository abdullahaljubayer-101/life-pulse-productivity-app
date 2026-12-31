import { z } from "zod";
import { isDay } from "./days.ts";
import { daySchema, optionalTextSchema, timeSchema } from "./inputs.ts";
import { newIdSchema } from "./new-id.ts";
import { currencyCodes } from "./preferences.ts";

// What both apps send and get for money. Every amount is a whole number of the smallest unit, like poisha, and always
// stands next to its currency. Amounts of two currencies are never added together.

export const entryKinds = ["spending", "income"] as const;
export type EntryKind = (typeof entryKinds)[number];

/** 999,999,999.99. All entries that somebody can have still fit into a number without any rounding. */
export const mostMoney = 99_999_999_999;
export const maxNoteLength = 100;

const amountText = "Please write an amount, like 250 or 250.50.";
export const amountSchema = z.int(amountText).min(1, amountText).max(mostMoney, "Please use an amount below 1,000,000,000.");
export const currencySchema = z.enum(currencyCodes, "Please choose a currency from the list.");

const entryFields = {
  kind: z.enum(entryKinds, "Please choose from the list."),
  amount: amountSchema,
  /** Like "Bus fare". */
  note: optionalTextSchema(maxNoteLength),
  categoryId: z.uuid("Please choose from the list.").nullable(),
  day: daySchema,
  time: timeSchema.nullable(),
};

export const newEntrySchema = z.object({
  id: newIdSchema,
  kind: entryFields.kind,
  amount: entryFields.amount,
  /** The one that the form showed next to the amount. */
  currency: currencySchema,
  note: entryFields.note.default(""),
  categoryId: entryFields.categoryId.default(null),
  day: entryFields.day,
  time: entryFields.time.default(null),
});
/** Without the currency: 100 taka do not become 100 dollars. */
export const changeEntrySchema = z.object(entryFields).partial();

/** No entry and no budget is older than this. */
export const firstMoneyDay = "2000-01-01";

/** `null` means that there is no budget from this month on. */
export const setBudgetSchema = z.object({ amount: amountSchema.nullable(), currency: currencySchema });

/** A month like "2026-12". */
export type Month = string;
export const isMonth = (text: string): boolean => /^\d{4}-\d{2}$/.test(text) && isDay(`${text}-01`);

const named = z.object({ id: z.uuid(), name: z.string() });

export const entrySchema = z.object({
  id: z.uuid(),
  kind: z.enum(entryKinds),
  amount: z.number(),
  currency: z.enum(currencyCodes),
  note: z.string(),
  category: named.nullable(),
  day: z.string(),
  time: z.string().nullable(),
  createdAt: z.iso.datetime(),
  isSample: z.boolean(),
});

/** Everything here is in one currency and is worked out from the entries with each question. */
const sums = { spent: z.number(), income: z.number() };

export const moneyOverviewSchema = z.object({
  month: z.string(),
  currency: z.enum(currencyCodes),
  ...sums,
  /** The budget that counts in this month, also when it was set for an earlier one. */
  budget: z.number().nullable(),
  /** Where the money went, the biggest first. `null` stands for entries without a category. */
  byCategory: z.array(z.object({ category: named.nullable(), spent: z.number() })),
});

export const moneyMonthSchema = moneyOverviewSchema.extend({
  entries: z.array(entrySchema),
  /** This month and the five before it, the oldest first. */
  months: z.array(z.object({ month: z.string(), ...sums })),
  /** Other currencies that this person has entries in. They count nowhere here. */
  otherCurrencies: z.array(z.enum(currencyCodes)),
  /** An example is in these numbers. */
  hasSamples: z.boolean(),
});

export const budgetSchema = z.object({ month: z.string(), amount: z.number().nullable(), currency: z.enum(currencyCodes) });

export type Entry = z.infer<typeof entrySchema>;
export type NewEntry = z.infer<typeof newEntrySchema>;
export type ChangeEntry = z.infer<typeof changeEntrySchema>;
export type SetBudget = z.infer<typeof setBudgetSchema>;
export type MoneyOverview = z.infer<typeof moneyOverviewSchema>;
export type MoneyMonth = z.infer<typeof moneyMonthSchema>;
export type Budget = z.infer<typeof budgetSchema>;
