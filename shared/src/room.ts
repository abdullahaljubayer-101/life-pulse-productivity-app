import { refused } from "./refused.ts";

/** How much one person can have at the same time. All open to-dos go to the web app in one answer. Money has as many categories as to-dos. */
export const room = { todos: 5000, openTodos: 500, projects: 100, categories: 30, habits: 20, entries: 5000 } as const;

const full = (what: string) => refused("not_allowed", `There is room for ${what}`);

// Each one gets the numbers of what is there already.

export function requireRoomForTodo({ all, open }: { all: number; open: number }): void {
  if (open >= room.openTodos) throw full(`${room.openTodos} open to-dos. Please finish or delete some first.`);
  if (all >= room.todos) throw full(`${room.todos} to-dos. Please delete some old ones first.`);
}
export function requireRoomForProject(all: number): void {
  if (all >= room.projects) throw full(`${room.projects} projects. Please delete some old ones first.`);
}
export function requireRoomForCategory(all: number, isForTodos: boolean): void {
  if (all >= room.categories) throw full(`${room.categories} ${isForTodos ? "categories" : "money categories"}. Please delete some first.`);
}
export function requireRoomForHabit(all: number): void {
  if (all >= room.habits) throw full(`${room.habits} habits, with the stopped ones. Please delete some first.`);
}
export function requireRoomForEntry(all: number): void {
  if (all >= room.entries) throw full(`${room.entries} money entries. Please delete some old ones first.`);
}
