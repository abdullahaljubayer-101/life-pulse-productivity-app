import type { ApiError } from "../api-error.ts";
import { longDayText, type Day } from "../days.ts";
import { monthNameText, moneyText } from "../money-rules.ts";
import type { Change } from "./changes.ts";
import type { NotSaved } from "./phone-file.ts";
import type { PlanData } from "./plan-data.ts";

/** "1 change" or "3 changes". */
export const countChanges = (count: number): string => (count === 1 ? "1 change" : `${count} changes`);
const wait = (count: number) => `${countChanges(count)} ${count === 1 ? "waits" : "wait"}.`;
const are = (count: number) => `${countChanges(count)} ${count === 1 ? "is" : "are"}`;
const them = (count: number) => (count === 1 ? "it" : "them");
const theyAre = (count: number) => (count === 1 ? "it is" : "they are");

/** What the phone app says about everything that is not on the server yet. */
export const offlineTexts = {
  /** Without names and without what it is about, because anybody can look at this page. */
  waitsForLogin: (count: number) => `${are(count)} waiting on this phone. Log in again to send ${them(count)}.`,

  othersTitle: "Somebody else was here before",
  others: (count: number) => `${are(count)} still waiting on this phone for another account. If you go on, ${theyAre(count)} deleted.`,
  othersDemo: (count: number) => `${are(count)} still waiting on this phone for an account. If you open the demo, ${theyAre(count)} deleted.`,
  othersConfirm: (count: number) => `Delete ${them(count)} and go on`,

  logOut: (count: number) => `${are(count)} not sent yet. If you log out now, ${theyAre(count)} lost.`,
  trying: "Sending your last changes",

  notSaved: (count: number) => `${countChanges(count)} could not be saved.`,
  aboutNotSaved: "The server did not take these changes, so you do not see them on the other pages. Everything else is saved.",
  allSaved: "Everything is saved",
  nothingLeft: "No change is left over here.",
  later: (count: number) => `With ${count === 1 ? "1 later change" : `${count} later changes`} of the same thing.`,
  deleteQuestion: (count: number) => `Do you want to delete ${countChanges(count)}? Nobody can bring ${them(count)} back.`,
} as const;

/** The bar on the pages with the plans. `null` when everything is as it should be. */
export function offlineBarText({ isConnected, problem, waitingCount, refusedCount }: OfflineBar): string | null {
  const reason = !isConnected ? "No internet." : problem && (reasons[problem.code] ?? "The server has a problem.");
  const texts = [reason, reason && waitingCount > 0 && wait(waitingCount), refusedCount > 0 && offlineTexts.notSaved(refusedCount)];
  return texts.filter(Boolean).join(" ") || null;
}
interface OfflineBar {
  isConnected: boolean;
  problem: ApiError | null;
  waitingCount: number;
  refusedCount: number;
}
const reasons: Record<string, string> = {
  no_connection: "The server cannot be reached.",
  update_required: "Please update the app.",
  too_many_requests: "These are many changes, so they need a few minutes.",
};

/** What a change that could not be saved was about, in one line. */
export function notSavedTitle({ changes: [first] }: NotSaved, data: PlanData | null, today: Day): string {
  return first ? titleOf(first, data, today) : "";
}
function titleOf({ kind, rowId, input }: Change, data: PlanData | null, today: Day): string {
  const quoted = (name: string | undefined) => (name ? `: ${name}` : "");
  const entry = (one: { kind?: string; amount: number; currency: Parameters<typeof moneyText>[1]; note?: string }) =>
    quoted([moneyText(one.amount, one.currency), one.note].filter(Boolean).join(", "));
  const [todo, project, habit, category, money] = [
    data?.todos.get(rowId)?.title,
    data?.projects.get(rowId)?.name,
    data?.habits.get(rowId)?.name,
    data?.categories.get(rowId)?.name,
    data?.entries.get(rowId),
  ];
  switch (kind) {
    case "category.add":
      return `New category${quoted(input.name)}`;
    case "category.rename":
      return `New name of a category${quoted(input.name)}`;
    case "category.remove":
      return `Deleted category${quoted(category)}`;
    case "project.add":
      return `New project${quoted(input.name)}`;
    case "project.change":
      return `Changed project${quoted(input.name ?? project)}`;
    case "project.remove":
      return `Deleted project${quoted(project)}`;
    case "todo.add":
      return `New to-do${quoted(input.title)}`;
    case "todo.change":
      return `Changed to-do${quoted(input.title ?? todo)}`;
    case "todo.step":
    case "todo.done":
      return `${input.isDone ? "Ticked off" : "Opened again"}${quoted(todo)}`;
    case "todo.remove":
      return `Deleted to-do${quoted(todo)}`;
    case "habit.add":
      return `New habit${quoted(input.name)}`;
    case "habit.change":
      return `Changed habit${quoted(input.name ?? habit)}`;
    case "habit.tick":
    case "habit.tap":
      return `Habit on ${longDayText(input.day, today)}${quoted(habit)}`;
    case "habit.remove":
      return `Deleted habit${quoted(habit)}`;
    case "entry.add":
      return `New ${input.kind}${entry(input)}`;
    case "entry.change":
      return `Changed money entry${money ? entry({ ...money, ...input }) : ""}`;
    case "entry.remove":
      return `Deleted money entry${money ? entry(money) : ""}`;
    case "budget.set":
      return `Budget for ${monthNameText(input.month, today)}: ${input.amount === null ? "none" : moneyText(input.amount, input.currency)}`;
  }
}
