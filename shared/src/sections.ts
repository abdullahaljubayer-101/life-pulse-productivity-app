import type { ColorName } from "./tokens.ts";

interface Section {
  name: string;
  color: Extract<ColorName, "todos" | "habits" | "money" | "groups" | "projects" | "quietSurface">;
  /** Shown until this part is built. */
  soon: string;
}

/** The parts of the app. Both apps read their names, colours and texts from here, so they always say the same. */
export const sections = {
  todos: {
    name: "To-dos",
    color: "todos",
    soon: "Here you will plan your day: to-dos with a time, a priority, small steps and reminders.",
  },
  calendar: {
    name: "Calendar",
    color: "quietSurface",
    soon: "Here you will see everything that has a date, in one month.",
  },
  projects: {
    name: "Projects",
    color: "projects",
    soon: "Here you will split bigger plans into to-dos, set a deadline and follow the progress.",
  },
  habits: {
    name: "Habits",
    color: "habits",
    soon: "Here you will tick off each day and watch your streak grow.",
  },
  groups: {
    name: "Groups",
    color: "groups",
    soon: "Here you will plan with friends: shared to-dos, chat and calls.",
  },
  money: {
    name: "Money",
    color: "money",
    soon: "Here you will write down what comes in and goes out, and see what is left of your budget.",
  },
} as const satisfies Record<string, Section>;

export type SectionKey = keyof typeof sections;
