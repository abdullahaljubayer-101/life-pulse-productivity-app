import type { Project, Samples } from "./todo.ts";

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

/** Longer sentences about to-dos, projects and the calendar. Both apps show the same ones. */
export const planTexts = {
  noTodos: "Everything is done, or nothing is planned yet.",
  noProjects: "A project holds the to-dos of a bigger plan, and shows how far you are.",
  noTodosInProject: "Add the first step of this plan.",
  nothingOnDay: "Nothing on this day.",
  search: "Finds to-dos with their notes and steps, and projects.",
  nothingFound: "Nothing with these words is in your to-dos and projects.",

  /** Groups come later. Until then, nothing may look as if somebody else could see a project. */
  privateProject: "Only you can see this project.",
  remindersOnPhone: "The phone app reminds you. This website cannot.",
  comingBack: "Finish it, and it comes again on its next day.",
  deleteRepeating: "It will not come again.",
  otherFirstDay: "It is due on its date first, and then on these days.",

  categories: "Categories sort your to-dos. When you delete one, its to-dos stay.",

  samples: ({ todos, projects }: Samples) => `You have ${countOfSamples(todos, projects)} as examples. Your own things stay when you remove them.`,
  samplesChanged: (changed: number) =>
    changed === 0
      ? "You have not changed any of them."
      : `You have changed or ticked off ${changed} of them. ${changed === 1 ? "It is" : "These are"} deleted too.`,
  noSamples: "Look around with a few invented to-dos and projects. You can remove them again with one tap.",
  removeSamples: ({ todos, projects }: Samples) => `Remove ${count(todos + projects, "sample")}`,
  samplesRemoved: "All samples are removed.",
  samplesAdded: "The samples are here. Have a look at your to-dos.",
} as const;

const countOfSamples = (todos: number, projects: number) => `${count(todos, "to-do")} and ${count(projects, "project")}`;

/** What happens to the to-dos of a project that is deleted. "Stay" is on until somebody chooses the other one. */
export const deleteProjectOptions = ({ todoCount }: Project): { value: "keep" | "delete"; name: string }[] => [
  { value: "keep", name: `Keep ${count(todoCount, "to-do")}` },
  { value: "delete", name: `Delete ${count(todoCount, "to-do")} too` },
];
