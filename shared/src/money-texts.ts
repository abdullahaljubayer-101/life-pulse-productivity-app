import { currencies, type Currency } from "./preferences.ts";
import { monthAfter, monthNameText, moneyText } from "./money-rules.ts";
import type { MoneyMonth, Month } from "./money.ts";

const inWords = (names: string[]) => [names.slice(0, -1).join(", "), ...names.slice(-1)].filter(Boolean).join(" and ");

/** Longer sentences about money. Both apps show the same ones. */
export const moneyTexts = {
  noEntries: "Write down what you spend and what you earn. The numbers of the month come from these entries.",
  /** The numbers are only worth something when everybody can see what is in them. */
  hasSamples: "Samples are in these numbers.",
  removeSamples: "Remove them in the settings",
  otherCurrencies: (others: Currency[]) =>
    `You also have entries in another currency: ${inWords(others.map((one) => currencies[one].name))}. They do not count here, because amounts of two currencies are never added together.`,
  budget: "It counts from this month on, until you change it. Earlier months stay as they are.",
  noBudget: "Without a budget, you only see what you have spent.",
  /** Stands next to the choice, so everybody knows it before the change. */
  currency:
    "Nothing is converted. Each entry and each budget keeps its currency, and Money counts only the ones in the currency that you choose here.",
  delete: "Do you want to delete this entry?",
} as const;

/** Like "Amount in taka (৳)". */
export const amountLabel = (currency: Currency): string => `Amount (${currencies[currency].sign})`;

/** Short enough to stand below a bar: "14.4k" and not "৳14,350". The whole amount is read out next to it. */
export function shortAmount(amount: number): string {
  const whole = Math.round(amount / 100);
  if (whole < 1000) return String(whole);
  const steps = [
    // A little below, because 999,999 would become "1000k".
    { from: 999_500_000, size: 1_000_000_000, name: "bn" },
    { from: 999_500, size: 1_000_000, name: "m" },
    { from: 1000, size: 1000, name: "k" },
  ];
  const { size, name } = steps.find((step) => whole >= step.from)!;
  const value = whole / size;
  return `${value < 99.95 ? Math.round(value * 10) / 10 : Math.round(value)}${name}`;
}

/** Like "December: ৳14,350 spent, ৳52,000 income". */
export const monthSumText = ({ month, spent, income }: MoneyMonth["months"][number], { currency }: Pick<MoneyMonth, "currency">, today: string): string =>
  `${monthNameText(month, today)}: ${moneyText(spent, currency)} spent, ${moneyText(income, currency)} income`;

/** Nobody can go to a month that has not begun. */
export const nextMonthOf = (month: Month, now: Month): Month | null => (month < now ? monthAfter(month) : null);

/** The names of the first categories have a small picture of their own. All others share one. */
export type EntryPicture = "food" | "home" | "transport" | "fun" | "phone" | "income" | "other";
const pictures: Record<string, EntryPicture> = { food: "food", rent: "home", transport: "transport", fun: "fun", "phone and internet": "phone" };
export const pictureOf = ({ kind, category }: Pick<MoneyMonth["entries"][number], "kind" | "category">): EntryPicture =>
  kind === "income" ? "income" : (pictures[category?.name.toLowerCase() ?? ""] ?? "other");
