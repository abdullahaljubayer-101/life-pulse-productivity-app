import { z } from "zod";
import { emailPreviewSchema } from "./account.ts";
import type { ChatRoomState } from "./chat-room.ts";
import type { Message } from "./chat.ts";

/** Whom somebody has blocked. The others never hear of it. */
export const blockedSchema = z.array(z.object({ id: z.uuid(), name: z.string() }));
export type Blocked = z.infer<typeof blockedSchema>[number];
export const blocksSchema = z.object({ blocked: blockedSchema });
/** More than anybody needs. Without an end, somebody could fill the database. */
export const mostBlocked = 200;

/** What became of a report. */
export const reportedSchema = z.object({
  /** `false` in the demo and for sample people. Then nobody gets an email, and the app only shows it. */
  isSent: z.boolean(),
  email: emailPreviewSchema.nullable(),
});
export type Reported = z.infer<typeof reportedSchema>;

export const blockTexts = {
  block: (name: string) =>
    `You do not see messages, photos and reactions of ${name} any more, in any group. ${name} is not told, and still sees what you write. You can take it back in the settings.`,
  /** After it was done. Their messages are gone from the page by then. */
  done: (name: string) => `You have blocked ${name}. You can take it back in the settings.`,
  none: "You have not blocked anybody. You can do it in a chat, with the button next to a message.",
  about: "You do not see what these people write, in any group. They are not told.",
  hidden: "Hidden, because you have blocked this person",
  report: (name: string) =>
    `An email with a copy of this message, the name of the group, and your name goes to Abdullah Al Jubayer, who runs Life Pulse. ${name} and the group are not told.`,
  reportShown: "This is only a demo, so no email is sent. You see it here.",
  reported: "Thank you. The email was sent.",
  reportedShown: "No email was sent. In a real group, this one would go to Abdullah Al Jubayer:",
} as const;

/** One message without the blocked people: their reactions, and their words in an answer of somebody else. */
function withoutTheirWords(message: Message, blocked: ReadonlySet<string>): Message {
  const { replyTo, reactions } = message;
  const quotesThem = replyTo?.author && blocked.has(replyTo.author.id);
  return {
    ...message,
    replyTo: replyTo && quotesThem ? { ...replyTo, author: null, text: blockTexts.hidden, hasPhoto: false, isDeleted: false } : replyTo,
    reactions: reactions.map(({ emoji, people }) => ({ emoji, people: people.filter((id) => !blocked.has(id)) })).filter(({ people }) => people.length > 0),
  };
}

/**
 * Everything of a chat that somebody sees who has blocked others. What happened in the group stays, like "Rafi has left".
 * The apps do this and not the API, because then it also works without internet, and live messages are the same for all.
 */
export function withoutBlocked<Chat extends Pick<ChatRoomState, "messages" | "typing">>(chat: Chat, blocked: ReadonlySet<string>): Chat {
  if (blocked.size === 0) return chat;
  const isSeen = ({ kind, author }: Message) => kind === "notice" || !author || !blocked.has(author.id);
  return {
    ...chat,
    messages: chat.messages.filter(isSeen).map((message) => withoutTheirWords(message, blocked)),
    typing: chat.typing.filter((id) => !blocked.has(id)),
  };
}
