import type { Habit, NewHabit } from "./habit.ts";

/** What stands in the inputs. */
export interface HabitForm {
  name: string;
  often: "once" | "counted";
  goal: string;
  unit: string;
  /** An empty text means that there is no reminder. */
  reminderTime: string;
}

export const emptyHabitForm: HabitForm = { name: "", often: "once", goal: "8", unit: "", reminderTime: "" };

export const habitFormOf = ({ name, goal, unit, reminderTime }: Habit): HabitForm => ({
  name,
  often: goal > 1 ? "counted" : "once",
  goal: goal > 1 ? String(goal) : emptyHabitForm.goal,
  unit,
  reminderTime: reminderTime ?? "",
});

/** What the API gets. Something that is no whole number becomes one that the schema refuses. */
export const habitInputOf = ({ name, often, goal, unit, reminderTime }: HabitForm): NewHabit => ({
  name,
  goal: often === "once" ? 1 : /^\d+$/.test(goal.trim()) ? Number(goal) : NaN,
  unit: often === "once" ? "" : unit,
  reminderTime: reminderTime || null,
});

export const oftenOptions: { value: HabitForm["often"]; name: string }[] = [
  { value: "once", name: "Once a day" },
  { value: "counted", name: "Many times a day" },
];
