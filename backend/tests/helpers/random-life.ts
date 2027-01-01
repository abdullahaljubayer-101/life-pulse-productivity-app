import {
  addDays,
  calendarAnswer,
  categoriesAnswer,
  dayIn,
  habitsAnswer,
  homeAnswer,
  moneyAnswer,
  monthAfter,
  monthOf,
  projectAnswer,
  projectsAnswer,
  searchAnswer,
  todosAnswer,
  type Viewer,
} from "@life-pulse/shared";
import { expect } from "vitest";
import type { Device } from "./devices.ts";
import type { RealPhone } from "./real-phone.ts";

// For tests that do hundreds of things at random and then look if the phone shows the same as the API.

export const timeZone = "Asia/Dhaka";
/** A small generator with a seed, because `Math.random` has none. */
export function dice(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return state / 2 ** 31;
  };
  const upTo = (count: number) => Math.floor(next() * count);
  return { upTo, chance: (share: number) => next() < share, one: <One>(from: readonly One[]): One => from[upTo(from.length)]! };
}
export type Dice = ReturnType<typeof dice>;

const byId = <One extends { id: string }>(rows: One[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
/** The apps sort these lists themselves, so their order says nothing. */
const sorted = (answer: unknown): unknown =>
  Object.fromEntries(
    Object.entries(answer as Record<string, unknown>).map(([name, value]) => [
      name,
      Array.isArray(value) && ["todos", "projects", "entries", "habits"].includes(name) ? byId(value as { id: string }[]) : value,
    ]),
  );

/** Every page of the phone next to the answer of the API. */
export async function expectSamePages(phone: RealPhone, web: Device) {
  const ask = async (path: string) => sorted((await web.send("get", path)).body);
  const now = new Date();
  const today = dayIn(timeZone, now);
  const viewer: Viewer = { timeZone, currency: "BDT", now };
  const data = phone.shown;
  expect(sorted(homeAnswer(data, viewer))).toEqual(await ask("/home"));
  expect(sorted(todosAnswer(data, viewer))).toEqual(await ask("/todos"));
  expect(sorted(projectsAnswer(data))).toEqual(await ask("/projects"));
  expect(sorted(habitsAnswer(data, viewer))).toEqual(await ask("/habits"));
  expect(categoriesAnswer(data)).toEqual((await web.send("get", "/categories")).body);
  for (const month of [monthOf(today), monthAfter(monthOf(today), -1)]) {
    expect(sorted(moneyAnswer(data, viewer, month))).toEqual(await ask(`/money/months/${month}`));
  }
  const [from, to] = [addDays(today, -20), addDays(today, 20)];
  expect(sorted(calendarAnswer(data, viewer, from, to))).toEqual(await ask(`/calendar?from=${from}&to=${to}`));
  expect(sorted(searchAnswer(data, viewer, "r"))).toEqual(await ask("/search?text=r"));
  for (const project of [...data.projects.keys()].slice(0, 4)) expect(sorted(projectAnswer(data, viewer, project))).toEqual(await ask(`/projects/${project}`));
}
