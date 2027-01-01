import type { Samples } from "./overview.ts";
import type { Project } from "./todo.ts";

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

/** Longer sentences about to-dos, projects and the calendar. Both apps show the same ones. */
export const planTexts = {
  noTodos: "Everything is done, or nothing is planned yet.",
  noProjects: "A project holds the to-dos of a bigger plan, and shows how far you are.",
  noTodosInProject: "Add the first step of this plan.",
  nothingOnDay: "Nothing on this day.",
  search: "Finds to-dos with their notes and steps, projects, habits, money and the names of groups.",
  nothingFound: "Nothing with these words is in your to-dos, projects, habits and money, and no group has this name.",

  /** Who can see a project is never a guess. */
  whoSees: ({ group, sharedBy }: Project, myId: string): string =>
    group ? `Everybody in ${group.name} can see this project.${sharedBy ? ` ${sharedBy.id === myId ? "You have" : `${sharedBy.name} has`} shared it.` : ""}` : "Only you can see this project.",
  remindersOnPhone: "The phone app reminds you. This website cannot.",
  comingBack: "Finish it, and it comes again on its next day.",
  deleteRepeating: "It will not come again.",
  otherFirstDay: "It is due on its date first, and then on these days.",

  categories: "Categories sort your to-dos and your money. When you delete one, everything in it stays.",

  samples: (samples: Samples) => `You have ${countOfSamples(samples)} as examples. Your own things stay when you remove them.`,
  samplesChanged: ({ changed, groups }: Samples) =>
    [
      changed === 0 ? "You have not changed any of them." : `You have changed or ticked off ${changed} of them. ${changed === 1 ? "It is" : "These are"} deleted too.`,
      groups > 0 && "The sample groups go with everything that you have written there. A project that you have shared there comes back to you.",
    ]
      .filter(Boolean)
      .join(" "),
  noSamples: "Look around with a few invented to-dos, projects, habits, money entries and groups. You can remove them again with one tap.",
  /** For somebody who was here before a part of the app was built, or who has deleted all samples of one part. */
  missingSamples: (samples: Samples) => `There are also examples for ${inWords(missingSamples(samples))}.`,
  removeSamples: (samples: Samples) => `Remove ${count(countAllSamples(samples), "sample")}`,
  samplesRemoved: "All samples are removed.",
  samplesAdded: "The samples are here. Have a look around.",
} as const;

const inWords = (parts: string[]) => [parts.slice(0, -1).join(", "), ...parts.slice(-1)].filter(Boolean).join(" and ");

function countOfSamples({ todos, projects, habits, entries, groups }: Samples): string {
  const parts = [
    todos > 0 && count(todos, "to-do"),
    projects > 0 && count(projects, "project"),
    habits > 0 && count(habits, "habit"),
    entries > 0 && count(entries, "money entry", "money entries"),
    groups > 0 && count(groups, "group"),
  ];
  return inWords(parts.filter((part) => part !== false));
}

export const countAllSamples = ({ todos, projects, habits, entries, groups }: Samples): number => todos + projects + habits + entries + groups;

/** The parts of the app without any sample. The API adds exactly these. */
export function missingSamples({ todos, projects, habits, entries, groups }: Samples): string[] {
  const parts = [todos + projects === 0 && "to-dos", habits === 0 && "habits", entries === 0 && "money", groups === 0 && "groups"];
  return parts.filter((part) => part !== false);
}

/** What happens to the to-dos of a project that is deleted. "Stay" is on until somebody chooses the other one. */
export const deleteProjectOptions = ({ todoCount }: Project): { value: "keep" | "delete"; name: string }[] => [
  { value: "keep", name: `Keep ${count(todoCount, "to-do")}` },
  { value: "delete", name: `Delete ${count(todoCount, "to-do")} too` },
];
