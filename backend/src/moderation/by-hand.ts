import type { Database } from "../ports/database.ts";
import type { FileStorage } from "../ports/file-storage.ts";

/** One thing that the person who runs Life Pulse can do after a report. It first says what it does, and then waits for a yes. */
export interface ByHand {
  description: string[];
  /** Nothing to do, only to read. */
  run?: () => Promise<string>;
}

export const howToUse = `npm run moderate --workspace backend -- <one of these>
  show <id of the group> <id of the message>
  delete-message <id of the group> <id of the message>
  lock <id of the person>
  unlock <id of the person>`;

/** A link to a photo works for this long. */
const linkSeconds = 300;

/** Reads what was typed behind the command. The ids are in the email of the report. */
export function byHand(database: Database, storage: FileStorage | null, [what, first = "", second = ""]: string[]): Promise<ByHand> {
  if (what === "show" && first && second) return showMessage(database, storage, first, second);
  if (what === "delete-message" && first && second) return deleteMessage(database, first, second);
  if (what === "lock" && first) return lock(database, first);
  if (what === "unlock" && first) return unlock(database, first);
  return Promise.resolve({ description: [howToUse] });
}

async function describeMessage(database: Database, groupId: string, id: string) {
  const { groups, messages } = database.repositories;
  const [group, message] = [await groups.find(groupId), await messages.find(groupId, id)];
  if (!group || !message || message.kind === "notice") throw new Error("This message is not there any more.");
  if (message.deletedAt) throw new Error("This message was deleted before.");
  const description = [
    `Group: ${group.name}`,
    `Written by: ${message.author ? `${message.author.name} (${message.author.id})` : "a deleted account"}`,
    `When: ${message.createdAt.toISOString()}`,
    `Text: ${message.text || "none"}`,
    `Photo: ${message.photo ? "yes" : "no"}`,
  ];
  return { message, description };
}

async function showMessage(database: Database, storage: FileStorage | null, groupId: string, id: string): Promise<ByHand> {
  const { message, description } = await describeMessage(database, groupId, id);
  const file = message.photo && (await database.repositories.files.find(groupId, message.photo.id));
  if (!file) return { description };
  const link = storage && (await storage.temporaryLink(file.storageKey, linkSeconds));
  return { description: [...description, link ? `Open the photo in the next 5 minutes: ${link}` : "For a link to the photo, set SUPABASE_URL and SUPABASE_SECRET_KEY."] };
}

async function deleteMessage(database: Database, groupId: string, id: string): Promise<ByHand> {
  const { description } = await describeMessage(database, groupId, id);
  return {
    description: [...description, "", 'This deletes the text and the photo for everybody. In its place stands "Deleted message". Nobody can bring it back.'],
    run: async () => {
      await database.change(groupId, (own) => own.messages.empty(groupId, [id], new Date()));
      return "The message is deleted. Open chats show it in a minute at the latest.";
    },
  };
}

async function findPerson(database: Database, id: string) {
  const person = await database.repositories.users.find(id);
  if (person?.kind !== "real") throw new Error("Nobody with an account has this id.");
  return `Person: ${person.name} (${person.email})`;
}

async function lock(database: Database, id: string): Promise<ByHand> {
  return {
    description: [await findPerson(database, id), "", "This logs the person out everywhere, and they cannot log in again. Nothing of theirs is deleted. You can take it back with unlock."],
    run: async () => {
      const { users, sessions } = database.repositories;
      await users.setLocked(id, new Date());
      await sessions.removeAll(id);
      return "The account is locked.";
    },
  };
}

async function unlock(database: Database, id: string): Promise<ByHand> {
  return {
    description: [await findPerson(database, id), "", "This person can log in again."],
    run: async () => {
      await database.repositories.users.setLocked(id, null);
      return "The account is open again.";
    },
  };
}
