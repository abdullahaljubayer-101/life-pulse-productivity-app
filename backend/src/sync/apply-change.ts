import type { Change, ChangeKind, ChangeOf } from "@life-pulse/shared";
import { addCategory, removeCategory, renameCategory } from "../categories/category-changes.ts";
import type { About } from "../changes/changes.ts";
import type { Moment } from "../changes/moment.ts";
import { addHabit, changeHabit, removeHabit, tapHabit } from "../habits/habit-changes.ts";
import { addEntry, changeEntry, removeEntry, setBudget } from "../money/money-changes.ts";
import { addProject, changeProject, removeProject } from "../projects/project-changes.ts";
import { addTodo, changeTodo, removeTodo, tickStep, tickTodo } from "../todos/todo-changes.ts";

/** `false` when there was nothing to do: what it is about is gone, or something with this id is here already. */
export function applyChange(moment: Moment, change: Change): Promise<boolean> {
  const apply = appliers[change.kind] as (moment: Moment, change: Change) => Promise<boolean>;
  return apply(moment, change);
}

/** What can be shared with a group. Everything else always belongs to the person. */
export function aboutOf(change: Change): About {
  switch (change.kind) {
    case "project.add":
      return { projectId: change.rowId, groupId: change.input.groupId };
    case "project.change":
    case "project.remove":
      return { projectId: change.rowId };
    case "todo.add":
    case "todo.change":
      return { todoId: change.rowId, projectId: change.input.projectId };
    case "todo.step":
    case "todo.done":
    case "todo.remove":
      return { todoId: change.rowId };
    default:
      return {};
  }
}

const appliers: { [Kind in ChangeKind]: (moment: Moment, change: ChangeOf<Kind>) => Promise<boolean> } = {
  "category.add": (moment, { rowId, input }) => addCategory(moment, rowId, input),
  "category.rename": (moment, { rowId, input }) => renameCategory(moment, rowId, input.name),
  "category.remove": (moment, { rowId }) => removeCategory(moment, rowId),

  "project.add": (moment, { rowId, input }) => addProject(moment, rowId, input),
  "project.change": (moment, { rowId, input }) => changeProject(moment, rowId, input),
  "project.remove": (moment, { rowId, input }) => removeProject(moment, rowId, input.todos === "delete"),

  "todo.add": (moment, { rowId, input }) => addTodo(moment, rowId, input),
  "todo.change": (moment, { rowId, input }) => changeTodo(moment, rowId, input),
  "todo.step": (moment, { rowId, input }) => tickStep(moment, rowId, input.stepId, input.isDone),
  "todo.done": (moment, { rowId, input }) => tickTodo(moment, rowId, input.isDone),
  "todo.remove": (moment, { rowId }) => removeTodo(moment, rowId),

  "habit.add": (moment, { rowId, input }) => addHabit(moment, rowId, input),
  "habit.change": (moment, { rowId, input }) => changeHabit(moment, rowId, input),
  "habit.tick": (moment, { rowId, input }) => tapHabit(moment, rowId, input),
  "habit.tap": (moment, { id, rowId, input }) => tapHabit(moment, rowId, { ...input, tapId: id }),
  "habit.remove": (moment, { rowId }) => removeHabit(moment, rowId),

  "entry.add": (moment, { rowId, input }) => addEntry(moment, rowId, input),
  "entry.change": (moment, { rowId, input }) => changeEntry(moment, rowId, input),
  "entry.remove": (moment, { rowId }) => removeEntry(moment, rowId),
  "budget.set": async (moment, { input: { month, ...input } }) => {
    await setBudget(moment, month, input);
    return true;
  },
};
