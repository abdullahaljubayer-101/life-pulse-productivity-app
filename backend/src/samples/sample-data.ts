import { randomUUID } from "node:crypto";
import { addDays, changeDue, dayIn, momentOf, noDate, weekdayOf, type Priority, type RepeatChoice } from "@life-pulse/shared";
import type { StoredCategory } from "../ports/category-repository.ts";
import type { StoredProject } from "../ports/project-repository.ts";
import type { StoredTodo } from "../ports/todo-repository.ts";
import type { User } from "../ports/user-repository.ts";

interface Sample {
  title: string;
  /** How many days from today. Without it, there is no date. */
  day?: number;
  time?: string;
  category?: "Home" | "Work" | "Health" | "Study";
  priority?: Priority;
  notes?: string;
  repeat?: RepeatChoice;
  steps?: { title: string; isDone: boolean }[];
  /** Finished this many days ago. */
  doneDaysAgo?: number;
}

const step = (title: string, isDone = false) => ({ title, isDone });
const forever = { until: null };

/** One day in the life of Nadia. Every date is counted from today, so it never looks old. All of it is invented. */
const everyday = (weekday: number): Sample[] => [
  { title: "Football with the team", day: 0, time: "17:30", category: "Health", repeat: { every: "week", weekdays: [weekday], ...forever } },
  {
    title: "Call the landlord",
    day: 0,
    time: "20:00",
    category: "Home",
    priority: "high",
    repeat: { every: "month", ...forever },
    steps: [step("Find the rent receipt", true), step("Ask about the kitchen tap")],
  },
  { title: "Morning walk", day: 0, time: "09:30", category: "Health", doneDaysAgo: 0 },
  { title: "Send project report", day: 0, time: "11:00", category: "Work", doneDaysAgo: 0 },
  {
    title: "Buy groceries",
    day: 0,
    time: "16:00",
    category: "Home",
    doneDaysAgo: 0,
    steps: [step("Rice and lentils", true), step("Vegetables", true), step("Tea", true)],
  },
  { title: "Prepare the team meeting", day: 1, time: "10:00", category: "Work", notes: "Three topics are enough: plan, budget, holidays." },
  { title: "Finish chapter 4", day: 3, category: "Study", steps: [step("Read it"), step("Write a short summary"), step("Do the exercises")] },
  { title: "Dentist", day: 6, time: "15:00", category: "Health" },
  { title: "Pay the electricity bill", day: 8, category: "Home", repeat: { every: "month", ...forever } },
  { title: "Team meeting", day: -5, time: "10:00", category: "Work", doneDaysAgo: 5 },
  { title: "Return the library books", day: -8, category: "Study", doneDaysAgo: 8 },
  { title: "Find a gift for Mum", category: "Home", priority: "low" },
];

const projects: { name: string; deadline: number; todos: Sample[] }[] = [
  {
    name: "Cox's Bazar trip",
    deadline: 2,
    todos: [
      { title: "Choose the dates", day: -9, doneDaysAgo: 9 },
      { title: "Ask for days off", day: -7, doneDaysAgo: 7 },
      { title: "Agree on the budget", day: -6, doneDaysAgo: 6 },
      { title: "Compare the hotels", day: -4, doneDaysAgo: 4 },
      { title: "Choose the hotel", day: -3, doneDaysAgo: 3 },
      { title: "Buy sunscreen", day: -2, doneDaysAgo: 2 },
      { title: "Book the bus seats", day: 1, time: "18:00", priority: "high" },
      { title: "Pack for the trip", day: 1, steps: [step("Charger and power bank"), step("Swimsuit"), step("Medicine")] },
      { title: "Print the hotel booking", day: 2 },
      { title: "Buy snacks for the bus", day: 2 },
    ],
  },
  {
    name: "Learn the guitar",
    deadline: 30,
    todos: [
      { title: "Buy new strings", day: -1, doneDaysAgo: 1 },
      { title: "Learn the first three chords", day: 4, category: "Study" },
      { title: "Play one whole song", day: 20, category: "Study" },
    ],
  },
];

/** What a new account and a demo visit start with. Categories that are missing by now are left out. */
export function sampleData(owner: User, categories: StoredCategory[], now: Date): { projects: StoredProject[]; todos: StoredTodo[] } {
  const today = dayIn(owner.timeZone, now);

  const toTodo = (sample: Sample, projectId: string | null): StoredTodo => ({
    id: randomUUID(),
    ownerId: owner.id,
    projectId,
    categoryId: categories.find(({ kind, name }) => kind === "todo" && name === sample.category)?.id ?? null,
    title: sample.title,
    notes: sample.notes ?? "",
    priority: sample.priority ?? "normal",
    ...(sample.day === undefined
      ? noDate
      : changeDue(noDate, { dueDay: addDays(today, sample.day), dueTime: sample.time ?? null, repeat: sample.repeat ?? null })),
    steps: (sample.steps ?? []).map((one) => ({ id: randomUUID(), ...one })),
    completedAt: sample.doneDaysAgo === undefined ? null : doneAt(sample.doneDaysAgo),
    createdAt: now,
    isSample: true,
    changedAt: null,
    fieldTimes: {},
    followsId: null,
    addedBy: null,
    assigneeId: null,
    completedBy: null,
  });
  /** What is done today was done a moment ago, because the time in the plan may still come. */
  const doneAt = (daysAgo: number) => (daysAgo === 0 ? now : momentOf(addDays(today, -daysAgo), "12:00", owner.timeZone));

  const made = projects.map(({ name, deadline, todos }) => {
    const project: StoredProject = {
      id: randomUUID(),
      ownerId: owner.id,
      name,
      deadline: addDays(today, deadline),
      finishedAt: null,
      createdAt: now,
      isSample: true,
      changedAt: null,
      fieldTimes: {},
      sharedBy: null,
    };
    return { project, todos: todos.map((sample) => toTodo(sample, project.id)) };
  });
  return {
    projects: made.map(({ project }) => project),
    todos: [...everyday(weekdayOf(today)).map((sample) => toTodo(sample, null)), ...made.flatMap(({ todos }) => todos)],
  };
}
