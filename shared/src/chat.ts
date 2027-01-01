import { z } from "zod";
import { blockedSchema } from "./blocks.ts";
import { memberKinds } from "./group.ts";
import { newIdSchema } from "./new-id.ts";
import { refused } from "./refused.ts";

// What both apps send and get for the chat of a group. The messages stand under the inputs.

export const reactionEmojis = ["👍", "❤️", "😂", "😮", "😢", "🎉"] as const;
export const reactionSchema = z.enum(reactionEmojis, "This reaction does not exist.");

/** Each group keeps its newest messages and photos. Older ones are deleted at night. */
export const chatRoom = { messages: 2000, photos: 200 } as const;
export const hoursToEdit = 24;
export const maxMessageLength = 1000;

const textSchema = z.string("Please write a message.").trim().max(maxMessageLength, `A message can have ${maxMessageLength} letters.`);

export const newMessageSchema = z
  .object({
    /** From the app, so a message that is sent twice is there once. */
    id: newIdSchema,
    text: textSchema.default(""),
    replyToId: z.uuid().nullable().default(null),
    /** Shows a to-do of the group as a card. */
    todoId: z.uuid().nullable().default(null),
  })
  .refine(({ text, todoId }) => text !== "" || todoId !== null, { path: ["text"], message: "Please write a message." });
export const changeMessageSchema = z.object({ text: textSchema.min(1, "Please write a message.") });
export const readSchema = z.object({ number: z.number().int().min(0) });

export const authorSchema = z.object({ id: z.uuid(), name: z.string(), kind: z.enum(memberKinds) });
const somebody = z.object({ id: z.uuid(), name: z.string() });

/** What the app itself says in the chat. `text` then has the name of the group or project. */
export const noticeKinds = ["made", "joined", "left", "removed", "owner", "renamed", "shared", "stopped"] as const;

export const messageSchema = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  /** Its place in the group: 1, 2, 3. */
  number: z.number(),
  /** Goes up with everything that happens in the chat. So an app can ask for all that is newer. */
  change: z.number(),
  kind: z.enum(["text", "todo", "notice"]),
  /** `null` when this person has deleted the account. */
  author: authorSchema.nullable(),
  text: z.string(),
  photo: z.object({ id: z.uuid(), width: z.number(), height: z.number() }).nullable(),
  /** `null` also when the to-do is not in the group any more. */
  todo: z.object({ id: z.uuid(), title: z.string(), isDone: z.boolean(), assignee: somebody.nullable() }).nullable(),
  notice: z.object({ kind: z.enum(noticeKinds), person: somebody.nullable() }).nullable(),
  replyTo: z
    .object({ id: z.uuid(), author: somebody.nullable(), text: z.string(), hasPhoto: z.boolean(), isDeleted: z.boolean() })
    .nullable(),
  reactions: z.array(z.object({ emoji: reactionSchema, people: z.array(z.uuid()) })),
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  isDeleted: z.boolean(),
});

/** A group keeps this much of its chat. The older ones are deleted at night. */
export const mostMessages = 2000;
export const mostChatPhotos = 200;

/** Either one part of the past, or everything that has changed since the `change` in the question. */
export const messagesSchema = z.object({
  /** The oldest one is first. */
  messages: z.array(messageSchema),
  /** How far the app is with this answer. */
  change: z.number(),
  /** There are more of them: older ones, or more changes. */
  hasMore: z.boolean(),
  /** What the app has from before this number was deleted to make room. */
  firstNumber: z.number(),
});

export const sampleAnswerSchema = z.object({ message: messageSchema.nullable() });

/** One line for each group: how many messages are new, and the last one. And whom this person has blocked, so the apps can hide them. */
export const chatsSchema = z.object({
  blocked: blockedSchema,
  chats: z.array(
    z.object({
      groupId: z.uuid(),
      unread: z.number(),
      readNumber: z.number(),
      change: z.number(),
      last: messageSchema.nullable(),
    }),
  ),
});

interface Viewer {
  personId: string;
  isGroupOwner: boolean;
}
type Known = Pick<Message, "kind" | "isDeleted"> & { author: { id: string } | null; createdAt: string };
export const mayDeleteMessage = ({ kind, isDeleted, author }: Known, { personId, isGroupOwner }: Viewer): boolean =>
  kind !== "notice" && !isDeleted && (isGroupOwner || author?.id === personId);
export const mayEditMessage = ({ kind, isDeleted, author, createdAt }: Known, personId: string, now: Date): boolean =>
  kind === "text" && !isDeleted && author?.id === personId && now.getTime() - new Date(createdAt).getTime() < hoursToEdit * 3_600_000;
export const mayAnswerMessage = ({ kind, isDeleted }: Pick<Known, "kind" | "isDeleted">): boolean => kind !== "notice" && !isDeleted;

export const tooLateToEdit = () => refused("not_allowed", `A message can be changed for ${hoursToEdit} hours. You can still delete it.`);

export type Message = z.infer<typeof messageSchema>;
export type NewMessage = z.infer<typeof newMessageSchema>;
export type Messages = z.infer<typeof messagesSchema>;
export type Chat = z.infer<typeof chatsSchema>["chats"][number];
export type NoticeKind = (typeof noticeKinds)[number];
export type ReactionEmoji = (typeof reactionEmojis)[number];

export const roomLeftSchema = z.enum(["enough", "little", "none"]);
export type RoomLeft = z.infer<typeof roomLeftSchema>;
/** An app says it in the chat, before something does not work. */
export const roomTexts = {
  messages: {
    little: "Our free database is nearly full. Soon nobody can send new messages until there is room again. Everything else still works.",
    full: "Our free database is full, so nobody can send new messages right now. Everything else still works.",
  },
  photos: {
    little: "Our free storage for photos is nearly full. Soon nobody can add new photos until there is room again. Everything else still works.",
    full: "Our free storage for photos is full, so nobody can add new photos right now. Everything else still works.",
  },
} as const;

/** The address of a photo works for some minutes. The app asks for a new one after that. */
export const photoLinkSchema = z.object({ url: z.string(), expiresAt: z.iso.datetime() });
/** The parts of the form next to the photo. */
export const newPhotoSchema = z.object({ id: newIdSchema, text: textSchema.default(""), replyToId: z.uuid().optional() });

/** Where and how an app listens. It needs a new pass before this one ends. */
export const channelSchema = z.object({
  /** `null` when there are no live messages now. The app then asks for new ones every 15 seconds. */
  live: z.object({ url: z.string(), key: z.string(), channel: z.string(), token: z.string(), expiresAt: z.iso.datetime() }).nullable(),
});
/** What the app hears while somebody has the chat on the screen, and asks once a minute. */
export const seenSchema = z.object({
  /** Who else has the chat open. */
  online: z.array(z.uuid()),
  reads: z.array(z.object({ personId: z.uuid(), number: z.number() })),
  /** The newest change. If the app is not that far, something did not arrive. */
  change: z.number(),
  isLive: z.boolean(),
  /** How much room the free database and the free storage still have for everybody. */
  room: z.object({ messages: roomLeftSchema, photos: roomLeftSchema }),
});

/** Everything that comes on a live channel. An app leaves out what it does not know. */
export const liveEvents = {
  /** One message that is new or was changed. `last` is the newest change, so the app sees if it missed one. */
  message: z.object({ message: messageSchema, last: z.number() }),
  /** Something has changed. The app asks what. */
  news: z.object({}),
  read: z.object({ personId: z.uuid(), number: z.number() }),
  typing: z.object({ personId: z.uuid() }),
  /** The channel has another name now. Whoever is still a member gets it from the API. */
  moved: z.object({}),
} as const;
export type LiveEvent = keyof typeof liveEvents;
/** In seconds. */
export const liveTimes = {
  /** Without live messages, the open chat asks this often. */
  ask: 15,
  /** The app tells that somebody looks at the chat. Whoever has not done so for the second time counts as away. */
  seen: 60,
  away: 130,
  /** How far somebody has read is told at most this often. */
  read: 2,
  typing: 3,
  /** As long as nobody says so again, the line goes away. */
  typingShown: 6,
} as const;

export type PhotoLink = z.infer<typeof photoLinkSchema>;
export type NewPhoto = z.infer<typeof newPhotoSchema>;
export type Seen = z.infer<typeof seenSchema>;
export type Channel = z.infer<typeof channelSchema>;
