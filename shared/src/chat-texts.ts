import type { ChatRoomState, WaitingMessage } from "./chat-room.ts";
import { hoursToEdit, mostChatPhotos, mostMessages, type Chat, type Message, type RoomLeft, roomTexts } from "./chat.ts";
import { dayIn, dayText, timeIn, timeText, type Day } from "./days.ts";
import { membersText } from "./group-texts.ts";
import type { Group, Member } from "./group.ts";

/** Everything that both apps say in a chat. */
export const chatTexts = {
  empty: "No messages yet. Say hello.",
  sampleReplies: "Sample members send ready-made replies.",
  deleted: "Deleted message",
  deletedAccount: "Deleted account",
  gonePhoto: "This photo was deleted to make room for new ones.",
  trimmed: `This is the start. A chat keeps its newest ${mostMessages.toLocaleString("en")} messages and ${mostChatPhotos} photos.`,
  over: "You are not in this group any more, or it was deleted.",
  noInternet: "No connection to the server. New messages come as soon as it is back.",
  slow: "Live messages are off right now. New ones come every 15 seconds.",
  waiting: "Waits for the internet",
  sending: "Sending",
  deleteOwn: "The message is deleted for everybody.",
  deleteOther: (name: string) => `The message of ${name} is deleted for everybody.`,
  editHint: `You can change a message for ${hoursToEdit} hours.`,
  noTodos: "This group has no open to-dos. Add some to a shared project first.",
  goneTodo: "This to-do is not in the group any more.",
} as const;

/** Who is meant, by the name that this person has now. */
export type NameOf = (person: { id: string; name: string } | null) => string;
export const namesIn = (members: Pick<Member, "id" | "name">[], myId: string): NameOf => {
  const names = new Map(members.map(({ id, name }) => [id, name]));
  return (person) => (person === null ? chatTexts.deletedAccount : person.id === myId ? "You" : (names.get(person.id) ?? person.name));
};

/** What the app itself says, like "Rafi has joined". */
export function noticeText({ notice, author, text }: Pick<Message, "notice" | "author" | "text">, nameOf: NameOf): string {
  const by = nameOf(author);
  const verb = by === "You" ? "have" : "has";
  const person = notice?.person ? nameOf(notice.person) : "";
  const whom = person === "You" ? "you" : person || "somebody";
  switch (notice?.kind) {
    case "made":
      return `${by} ${verb} made the group`;
    case "joined":
      return `${by} ${verb} joined`;
    case "left":
      return `${by} ${verb} left`;
    case "removed":
      return `${by} ${verb} removed ${whom}`;
    case "owner":
      return person === "You" ? "You are the owner now" : `${person || "Somebody else"} is the owner now`;
    case "renamed":
      return `${by} ${verb} changed the name to "${text}"`;
    case "shared":
      return `${by} ${verb} shared the project "${text}"`;
    case "stopped":
      return `"${text}" is not shared any more`;
    default:
      return "Something in the group has changed";
  }
}

/** Its photo was deleted at night, and it had no words. */
export const isGonePhoto = ({ kind, text, photo, isDeleted }: Pick<Message, "kind" | "text" | "photo" | "isDeleted">): boolean => kind === "text" && !text && !photo && !isDeleted;

/** One line for a message, where there is no room for more. */
export function shortMessage({ kind, text, hasPhoto, isDeleted, todo }: { kind?: Message["kind"]; text: string; hasPhoto: boolean; isDeleted: boolean; todo?: Message["todo"] }): string {
  if (isDeleted) return chatTexts.deleted;
  if (kind === "text") return text || "Photo";
  return text || (hasPhoto ? "Photo" : todo ? `To-do: ${todo.title}` : "To-do");
}
/** The last message of a chat on Groups and Home, like "Rafi: I found a bus". */
export function lastMessageText({ last }: Pick<Chat, "last">, nameOf: NameOf): string {
  if (!last) return chatTexts.empty;
  if (last.kind === "notice") return noticeText(last, nameOf);
  const line = shortMessage({ ...last, hasPhoto: last.photo !== null });
  return last.author ? `${nameOf(last.author)}: ${line}` : line;
}
export const unreadText = (unread: number): string => (unread > 99 ? "99+" : String(unread));
export const unreadLabel = (unread: number): string => `${unread} new ${unread === 1 ? "message" : "messages"}`;

/** Below the name of the group, like "5 members, 3 online". The person who looks is always there too. */
export const presenceText = ({ members }: Group, online: string[]): string =>
  online.length > 0 ? `${membersText(members.length)}, ${online.filter((id) => members.some((member) => member.id === id)).length + 1} online` : membersText(members.length);

export function typingText(typing: string[], members: Member[]): string {
  const names = members.flatMap(({ id, name }) => (typing.includes(id) ? [name] : []));
  if (names.length === 0) return "";
  if (names.length > 2) return "Several people are typing";
  return `${names.join(" and ")} ${names.length === 1 ? "is" : "are"} typing`;
}

/** What the page says above the field, when something does not work as usual. */
export function roomNotes(room: ChatRoomState["room"]): string[] {
  const note = (left: RoomLeft, { little, full }: { little: string; full: string }) => (left === "little" ? [little] : left === "none" ? [full] : []);
  return [...note(room.messages, roomTexts.messages), ...note(room.photos, roomTexts.photos)];
}

/** One line of the chat. What belongs together stands together: one day, and then one person. */
export type ChatLine =
  | { kind: "day"; key: string; text: string }
  | { kind: "notice"; key: string; message: Message }
  | { kind: "message"; key: string; message: Message; isMine: boolean; isFirst: boolean; isLast: boolean; time: string; seenBy: string }
  | { kind: "waiting"; key: string; message: WaitingMessage };

const closeTogether = 5 * 60_000;

/** The messages as both apps draw them. */
export function chatLines(
  { messages, waiting, reads }: Pick<ChatRoomState, "messages" | "waiting" | "reads">,
  { myId, members, timeZone, now }: { myId: string; members: Member[]; timeZone: string; now: Date },
): ChatLine[] {
  const today = dayIn(timeZone, now);
  const lines: ChatLine[] = [];
  let shownDay: Day | null = null;
  const lastOwn = messages.findLast((one) => one.author?.id === myId && one.kind !== "notice" && !one.isDeleted);
  const belongsTo = (one: Message | undefined, other: Message | undefined): boolean =>
    one !== undefined &&
    other !== undefined &&
    one.kind !== "notice" &&
    other.kind !== "notice" &&
    one.author?.id === other.author?.id &&
    dayIn(timeZone, new Date(one.createdAt)) === dayIn(timeZone, new Date(other.createdAt)) &&
    Math.abs(new Date(other.createdAt).getTime() - new Date(one.createdAt).getTime()) < closeTogether;
  for (const [place, message] of messages.entries()) {
    const at = new Date(message.createdAt);
    const day = dayIn(timeZone, at);
    if (day !== shownDay) lines.push({ kind: "day", key: day, text: dayText(day, today) });
    shownDay = day;
    if (message.kind === "notice") {
      lines.push({ kind: "notice", key: message.id, message });
      continue;
    }
    lines.push({
      kind: "message",
      key: message.id,
      message,
      isMine: message.author?.id === myId,
      isFirst: !belongsTo(messages[place - 1], message),
      isLast: !belongsTo(message, messages[place + 1]),
      time: timeText(timeIn(timeZone, at)),
      seenBy: message === lastOwn ? seenText(message.number, reads, members, myId) : "",
    });
  }
  return [...lines, ...waiting.map((message): ChatLine => ({ kind: "waiting", key: message.id, message }))];
}

function seenText(number: number, reads: ChatRoomState["reads"], members: Member[], myId: string): string {
  const others = members.filter(({ id }) => id !== myId);
  const seen = others.filter(({ id }) => reads.some((one) => one.personId === id && one.number >= number));
  if (seen.length === 0) return "";
  return seen.length === others.length && others.length > 1 ? "Seen by everybody" : `Seen by ${seen.length === 1 ? seen[0]!.name : seen.length}`;
}

/** Everybody keeps one colour in a group, so the eye finds a person again. */
export const personColors = ["habits", "money", "todos", "projects", "groups"] as const;
export const personColor = (id: string | undefined, members: Pick<Member, "id">[]): (typeof personColors)[number] =>
  personColors[Math.max(0, members.findIndex((member) => member.id === id)) % personColors.length]!;

/** A text with its web addresses, so they can be opened. Only whole ones, because a guess would surprise. */
export function partsWithLinks(text: string): { text: string; isLink: boolean }[] {
  return text
    .split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]}'])/g)
    .map((part, place) => ({ text: part, isLink: place % 2 === 1 }))
    .filter((part) => part.text !== "");
}

const timeOf = (chat: Chat | undefined): number => (chat?.last ? new Date(chat.last.createdAt).getTime() : 0);
/** Where something has happened last comes first. Groups without an answer of the API yet stay behind them. */
export function groupsByNews<One extends Pick<Group, "id">>(groups: One[], chats: Chat[]): { group: One; chat: Chat | undefined }[] {
  return groups.map((group) => ({ group, chat: chats.find(({ groupId }) => groupId === group.id) })).sort((a, b) => timeOf(b.chat) - timeOf(a.chat));
}
export const allUnread = (chats: Chat[]): number => chats.reduce((sum, { unread }) => sum + unread, 0);
