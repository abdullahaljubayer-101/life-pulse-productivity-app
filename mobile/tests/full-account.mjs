// An account as full as it can be, as one answer of `POST /sync`: 5,000 to-dos with 500 open ones, 5,000 money entries,
// and 20 habits with a year of days.
import { randomUUID } from "node:crypto";

const dayBefore = (today, count) => new Date(Date.parse(today) - count * 86_400_000).toISOString().slice(0, 10);

export function fullAccount(today) {
  const many = (count, make) => Array.from({ length: count }, (_, place) => make(place));
  const createdAt = `${dayBefore(today, 365)}T06:00:00.000Z`;
  const own = () => ({ id: randomUUID(), createdAt, isSample: false });
  const categories = ["todo", "spending", "income"].flatMap((kind) => many(10, (place) => ({ id: randomUUID(), kind, name: `${kind} ${place}` })));
  const projects = many(100, (place) => ({ ...own(), name: `Project ${place}`, deadline: dayBefore(today, -place), finishedAt: null }));
  const todos = many(5000, (place) => ({
    ...own(),
    title: `To-do number ${place}`,
    notes: "A few words about it, like most people write them.",
    dueDay: place % 3 === 0 ? dayBefore(today, (place % 60) - 30) : null,
    dueTime: null,
    priority: "normal",
    categoryId: categories[place % 10].id,
    projectId: projects[place % 100].id,
    repeat: null,
    reminderMinutes: null,
    steps: many(place % 3, (step) => ({ id: randomUUID(), title: `Step ${step}`, isDone: false })),
    completedAt: place < 500 ? null : `${dayBefore(today, place % 300)}T06:00:00.000Z`,
    changedAt: null,
    followsId: null,
  }));
  const habits = many(20, (place) => ({ ...own(), name: `Habit ${place}`, goal: 1, unit: "", reminderTime: "20:00", round: 1, stoppedAt: null }));
  const habitDays = habits.flatMap(({ id: habitId }) => many(365, (place) => ({ habitId, day: dayBefore(today, place + 1), count: 1, goal: 1, round: 1 })));
  const entries = many(5000, (place) => ({
    ...own(),
    kind: "spending",
    amount: 12_500,
    currency: "BDT",
    note: `Shop ${place}`,
    categoryId: categories[10 + (place % 10)].id,
    day: dayBefore(today, place % 365),
    time: null,
  }));
  const budgets = [{ currency: "BDT", month: dayBefore(today, 300).slice(0, 7), amount: 2_000_000, isSample: false }];
  return {
    now: new Date().toISOString(),
    results: [],
    isWhole: true,
    rows: { categories, projects, todos, habits, habitDays, entries, budgets },
    deleted: [],
    cursor: "full",
    hasMore: false,
  };
}
