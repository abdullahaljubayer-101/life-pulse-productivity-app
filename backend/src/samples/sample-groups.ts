import { randomUUID } from "node:crypto";
import { addDays, changeDue, dayIn, firstPreferences, momentOf, noDate, type ReactionEmoji } from "@life-pulse/shared";
import { newChannelKey } from "../groups/channel-key.ts";
import type { Repositories } from "../ports/database.ts";
import type { NewStoredMessage } from "../ports/message-repository.ts";
import type { StoredProject } from "../ports/project-repository.ts";
import type { StoredTodo } from "../ports/todo-repository.ts";
import type { User } from "../ports/user-repository.ts";

const ids = {
  Rafi: "ca037699-a39d-475a-a73e-f4e82692a0ec",
  Tisha: "0cb1370a-3e5f-4bcd-9d99-b4cf596acd42",
  Imran: "7456b62f-24a4-4189-b074-63440bc85af5",
  Mitu: "4fc6e98d-6137-490a-908f-481bca122645",
};
type SampleName = keyof typeof ids;
/** One of the sample people, or the person whose account it is. */
type Who = SampleName | "me";

/** The same four for everybody. They have no login, and nobody can change them. */
const samplePeople = Object.entries(ids).map(
  ([name, id]): User => ({
    id,
    kind: "sample",
    authSubject: null,
    visitId: null,
    email: `${name.toLowerCase()}@sample.invalid`,
    name,
    photoFileId: null,
    ...firstPreferences,
    createdAt: new Date("2027-01-01T00:00:00Z"),
  }),
);

interface SampleTodo {
  title: string;
  /** How many days from today. Without it, there is no date. */
  day?: number;
  for?: Who;
  /** Finished this many days ago. */
  doneDaysAgo?: number;
}
interface SampleMessage {
  by: Who;
  text: string;
  /** A day before today and a time, or how many minutes ago. */
  at: [daysAgo: number, time: string] | number;
  /** The place of another message in this list. */
  answers?: number;
  /** The title of a to-do of this group. */
  todo?: string;
  reactions?: [ReactionEmoji, ...Who[]][];
}
interface SampleGroup {
  name: string;
  people: SampleName[];
  /** How many days from today the deadline is. */
  project: { name: string; deadline?: number; todos: SampleTodo[] };
  messages: SampleMessage[];
  /** So many of them are new for the person. */
  unread: number;
}

/** All of it is invented. Every date is counted from today, so it never looks old. */
const groups: SampleGroup[] = [
  {
    name: "Cox's Bazar trip",
    people: ["Tisha", "Rafi", "Imran", "Mitu"],
    project: {
      name: "Hotel and bus",
      todos: [
        { title: "Book the hotel", day: -3, for: "Tisha", doneDaysAgo: 3 },
        { title: "Find a night bus", day: 1, for: "Rafi" },
        { title: "Collect the money", day: 2, for: "me" },
        { title: "List the places to see", for: "Mitu" },
        { title: "Bring a first-aid kit", day: 2 },
      ],
    },
    messages: [
      { by: "Tisha", text: "The hotel is booked. Two rooms, and we can see the sea!", at: [2, "19:40"], reactions: [["🎉", "me", "Rafi"]] },
      { by: "me", text: "Great! How do we pay?", at: [2, "19:52"], answers: 0 },
      { by: "Tisha", text: "One of us collects the money. Can you do it?", at: [2, "19:55"], todo: "Collect the money" },
      { by: "Imran", text: "Should we take the night bus or the one in the morning?", at: [1, "21:05"] },
      { by: "Mitu", text: "The night bus! Then we have the whole first day at the beach.", at: [1, "21:08"], answers: 3, reactions: [["👍", "Tisha", "Imran"]] },
      { by: "me", text: "Night bus for me too.", at: [1, "21:15"] },
      { by: "Rafi", text: "I found one at 10 pm. Shall I book five seats?", at: 50 },
      { by: "Tisha", text: "Yes please!", at: 42, answers: 6 },
    ],
    unread: 2,
  },
  {
    name: "Weekend Team",
    people: ["Imran", "Rafi", "Tisha"],
    project: {
      name: "Football on the weekend",
      deadline: 5,
      todos: [
        { title: "Book the field", day: -1, for: "Imran", doneDaysAgo: 1 },
        { title: "Bring the ball", day: 5, for: "Rafi" },
        { title: "Bring water for everybody", day: 5 },
      ],
    },
    messages: [
      { by: "Imran", text: "Football on the weekend, who is in?", at: [3, "18:20"], reactions: [["👍", "Rafi", "Tisha"]] },
      { by: "me", text: "I am in.", at: [3, "18:45"] },
      { by: "Imran", text: "The field is ours from 5 to 7 pm.", at: [1, "17:30"], reactions: [["🎉", "me"]] },
    ],
    unread: 0,
  },
];

/** Two filled groups with sample people. They are made in the same step as the person, or later with "Add sample data". */
export async function addSampleGroups(own: Pick<Repositories, "users" | "groups" | "projects" | "todos" | "messages">, owner: User, now: Date): Promise<void> {
  await own.users.addSamplePeople(samplePeople);
  for (const [place, sample] of groups.entries()) await addSampleGroup(own, owner, now, sample, place);
}

async function addSampleGroup(own: Parameters<typeof addSampleGroups>[0], owner: User, now: Date, { name, people, project, messages, unread }: SampleGroup, place: number): Promise<void> {
  const groupId = randomUUID();
  const today = dayIn(owner.timeZone, now);
  const idOf = (who: Who) => (who === "me" ? owner.id : ids[who]);
  const moment = (daysAgo: number, time: string) => momentOf(addDays(today, -daysAgo), time, owner.timeZone);

  // The order in which somebody joined is the order on the pages.
  const joinedAt = (minute: number) => new Date(now.getTime() + place * 1000 + minute);
  const members = [{ userId: owner.id, role: "owner" as const, joinedAt: joinedAt(0) }, ...people.map((one, index) => ({ userId: ids[one], role: "member" as const, joinedAt: joinedAt(index + 1) }))];
  await own.groups.add({ id: groupId, name, visitId: owner.visitId, isSample: true, channelKey: newChannelKey(), createdAt: now }, members);

  const isNew = { createdAt: now, isSample: true, changedAt: null, fieldTimes: {} };
  // Nobody has brought it, so it goes together with the group.
  const shared: StoredProject = { id: randomUUID(), ownerId: groupId, name: project.name, deadline: project.deadline === undefined ? null : addDays(today, project.deadline), finishedAt: null, ...isNew, sharedBy: null };
  await own.projects.add([shared]);
  const todos = project.todos.map(
    ({ title, day, for: assignee, doneDaysAgo }): StoredTodo => ({
      id: randomUUID(),
      ownerId: groupId,
      projectId: shared.id,
      categoryId: null,
      title,
      notes: "",
      priority: "normal",
      ...(day === undefined ? noDate : changeDue(noDate, { dueDay: addDays(today, day), dueTime: null, repeat: null })),
      steps: [],
      completedAt: doneDaysAgo === undefined ? null : moment(doneDaysAgo, "12:00"),
      ...isNew,
      followsId: null,
      addedBy: null,
      assigneeId: assignee ? idOf(assignee) : null,
      completedBy: doneDaysAgo === undefined || !assignee ? null : idOf(assignee),
    }),
  );
  await own.todos.add(todos);

  const messageIds = messages.map(() => randomUUID());
  const message = (fields: Partial<NewStoredMessage>): NewStoredMessage => ({
    id: randomUUID(), groupId, authorId: owner.id, kind: "text", text: "", fileId: null, todoId: null, replyToId: null, notice: null, personId: null, createdAt: now, ...fields,
  });
  const written = messages.map(({ by, text, at, answers, todo }, index) =>
    message({
      id: messageIds[index]!,
      authorId: idOf(by),
      kind: todo ? "todo" : "text",
      text,
      todoId: todos.find(({ title }) => title === todo)?.id ?? null,
      replyToId: answers === undefined ? null : messageIds[answers]!,
      createdAt: typeof at === "number" ? new Date(now.getTime() - at * 60_000) : moment(...at),
    }),
  );
  const start = new Date(written[0]!.createdAt.getTime() - 60_000);
  const notices = [message({ kind: "notice", notice: "made", text: name, createdAt: start }), message({ kind: "notice", notice: "shared", text: project.name, createdAt: start })];
  const all = [...notices, ...written];
  await own.messages.fill(groupId, {
    messages: all,
    reactions: messages.flatMap(({ reactions = [] }, index) => reactions.flatMap(([emoji, ...who]) => who.map((one) => ({ messageId: messageIds[index]!, userId: idOf(one), emoji })))),
    reads: members.map(({ userId }) => ({ userId, number: userId === owner.id ? all.length - unread : all.length })),
  });
}
