import type { NoticeKind, ReactionEmoji } from "@life-pulse/shared";
import type { User } from "./user-repository.ts";

/** What is written down. The database gives the numbers. */
export interface NewStoredMessage {
  id: string;
  groupId: string;
  authorId: string | null;
  kind: "text" | "todo" | "notice";
  text: string;
  fileId: string | null;
  todoId: string | null;
  replyToId: string | null;
  /** Only for what the app itself says: what has happened, and to whom. */
  notice: NoticeKind | null;
  personId: string | null;
  createdAt: Date;
}

export interface Person {
  id: string;
  name: string;
}
/** A message with everything that stands next to it, as it is now. */
export interface StoredMessage extends Pick<NewStoredMessage, "id" | "groupId" | "kind" | "text" | "notice" | "createdAt"> {
  /** Its place in the group: 1, 2, 3, without a gap. */
  number: number;
  /** Goes up by one with each message that is new or looks different. So an app can ask for all that is newer. */
  change: number;
  author: (Person & Pick<User, "kind">) | null;
  person: Person | null;
  photo: { id: string; width: number; height: number } | null;
  /** `null` also when it is not in the group any more. */
  todo: { id: string; title: string; completedAt: Date | null; assignee: Person | null } | null;
  replyTo: { id: string; author: Person | null; text: string; hasPhoto: boolean; isDeleted: boolean } | null;
  reactions: { emoji: ReactionEmoji; userId: string }[];
  editedAt: Date | null;
  deletedAt: Date | null;
}

export interface ChatState {
  /** The newest number and the newest change. */
  number: number;
  change: number;
  /** The oldest message that is still there, or the next one when there is none. */
  firstNumber: number;
}
export interface OwnChat extends ChatState {
  groupId: string;
  readNumber: number;
  /** Without the own messages, notices, deleted ones and those of blocked people. */
  unread: number;
  /** The newest one of somebody who is not blocked, or a notice. */
  last: StoredMessage | null;
}

export interface MostInChat {
  messages: number;
  photos: number;
}

export interface FilledChat {
  messages: NewStoredMessage[];
  reactions: { messageId: string; userId: string; emoji: ReactionEmoji }[];
  reads: { userId: string; number: number }[];
}

/**
 * The chat of a group. It takes the id of a group, so first ask who is in it. Everything that writes goes into
 * `database.change(groupId)`. Then the numbers come in the order in which others can see the messages, and nobody misses one.
 */
export interface MessageRepository {
  /** `false` when the id is taken. */
  add(message: NewStoredMessage): Promise<boolean>;
  /** The chat of a new group, in one step. The first message gets number 1. */
  fill(groupId: string, chat: FilledChat): Promise<void>;
  find(groupId: string, id: string): Promise<StoredMessage | null>;
  /** The newest ones before this number, with the oldest of them first. */
  listBefore(groupId: string, before: number | null, limit: number): Promise<StoredMessage[]>;
  /** What is new or was changed after this change, in the order in which it happened. */
  listSince(groupId: string, change: number, limit: number): Promise<StoredMessage[]>;
  stateOf(groupId: string): Promise<ChatState>;
  /** Of all groups of this person. */
  listOwn(userId: string): Promise<OwnChat[]>;

  /** Replies show the first words of this message, so they change too. */
  edit(groupId: string, id: string, text: string, now: Date): Promise<void>;
  /** Only the place of the message stays. Its photo goes from the storage. */
  empty(groupId: string, ids: string[], now: Date): Promise<void>;
  /** `false` when it was so already. */
  react(groupId: string, id: string, userId: string, emoji: ReactionEmoji, isOn: boolean): Promise<boolean>;
  /** The cards of a to-do, of all to-dos of a project, or of all that a person has to do, will look different. `false` when there are none. */
  touchCards(groupId: string, about: { todoId: string } | { projectId: string } | { assigneeId: string }): Promise<boolean>;

  /** Never goes back. `false` when it was read already. */
  setRead(groupId: string, userId: string, number: number): Promise<boolean>;
  /** How far each member has read. */
  listReads(groupId: string): Promise<{ userId: string; number: number }[]>;

  /** The groups with more than this. */
  listFull(most: MostInChat): Promise<string[]>;
  /**
   * Only the newest ones stay. Of a message whose photo goes, the words stay. Returns how many messages and photos went.
   */
  trim(groupId: string, most: MostInChat): Promise<number>;

  /** Everything that this person has written in the group and not deleted, with the oldest first. */
  listOfAuthor(groupId: string, userId: string): Promise<StoredMessage[]>;
  /** Empties what this person has written in the group, and takes their reactions and their name out of it. */
  forgetPerson(groupId: string, userId: string, now: Date): Promise<void>;
  /** The groups where something of this person is left, also those that they are not in any more. */
  listGroupsWith(userId: string): Promise<string[]>;
}
