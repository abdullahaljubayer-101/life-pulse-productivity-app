import type { Entry } from "@life-pulse/shared";
import type { EntryWithCategory } from "../ports/money-repository.ts";

export const toEntry = ({ id, kind, amount, currency, note, category, day, time, createdAt, isSample }: EntryWithCategory): Entry => ({
  id,
  kind,
  amount,
  currency,
  note,
  category,
  day,
  time,
  createdAt: createdAt.toISOString(),
  isSample,
});
