import { randomUUID } from "node:crypto";
import type { StoredBudget, StoredEntry } from "../../src/ports/money-repository.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { noon } from "./people.ts";

export const aStoredEntry = (owner: User, change: Partial<StoredEntry> = {}): StoredEntry => ({
  id: randomUUID(),
  ownerId: owner.id,
  kind: "spending",
  amount: 18_000,
  currency: "BDT",
  categoryId: null,
  note: "",
  day: "2027-01-10",
  time: null,
  createdAt: noon,
  isSample: false,
  changedAt: null, fieldTimes: {},
  ...change,
});

export const aBudget = (owner: User, change: Partial<StoredBudget> = {}): StoredBudget => ({
  ownerId: owner.id,
  currency: "BDT",
  month: "2027-01",
  amount: 2_000_000,
  isSample: false,
  changedAt: null,
  ...change,
});
