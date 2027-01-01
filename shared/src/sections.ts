import type { ColorName } from "./tokens.ts";

interface Section {
  name: string;
  color: Extract<ColorName, "todos" | "habits" | "money" | "groups" | "projects" | "quietSurface">;
}

/** The parts of the app. Both apps read their names, colours and texts from here, so they always say the same. */
export const sections = {
  todos: {
    name: "To-dos",
    color: "todos",
  },
  calendar: {
    name: "Calendar",
    color: "quietSurface",
  },
  projects: {
    name: "Projects",
    color: "projects",
  },
  habits: {
    name: "Habits",
    color: "habits",
  },
  groups: {
    name: "Groups",
    color: "groups",
  },
  money: {
    name: "Money",
    color: "money",
  },
} as const satisfies Record<string, Section>;

export type SectionKey = keyof typeof sections;
