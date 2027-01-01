import { ChatRoom, type AskApi, type OpenLive, type SavedChat } from "../chat-room.ts";
import { chatsSchema, type Chat } from "../chat.ts";
import type { PhoneFile } from "./phone-file.ts";

interface ChatsParts {
  file: PhoneFile;
  myId: string;
  /** Asks the API with the key of this person, whoever is logged in by then. */
  ask: AskApi;
  openLive: OpenLive;
  /** The ids of all groups that the phone knows. */
  groupIds: () => string[];
  /** Somebody has come or gone, or a project was shared. */
  onGroupChanged: () => void;
}
export interface ChatsState {
  /** One for each group, with what is new and the last message. */
  chats: Chat[];
  /** Messages that the API does not have yet, also the ones that it has refused. */
  unsentCount: number;
}

/** The phone keeps this many of each group for a time without internet. */
const keptMessages = 50;
/** The plans are asked after every tap. The chats do not need that. */
const shortestPause = 25_000;

/**
 * The chats of the person who is logged in, in the memory of the phone and in its file. A text that somebody writes is
 * in the file before it is on the screen, and it is sent as soon as there is internet, whatever page is open by then.
 */
export class PhoneChats {
  private readonly parts: ChatsParts;
  private readonly rooms = new Map<string, ChatRoom>();
  private readonly listeners = new Set<() => void>();
  private chats: Chat[];
  private state: ChatsState = { chats: [], unsentCount: 0 };
  private askedAt = 0;
  private isStopped = false;

  constructor(parts: ChatsParts) {
    this.parts = parts;
    this.chats = parts.file.chatList();
    for (const { groupId, chat } of parts.file.chats()) this.addRoom(groupId, chat);
    this.state = this.look();
  }

  readonly getState = (): ChatsState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The chat of one group. It stays the same object, until the person is not in the group any more. */
  room(groupId: string): ChatRoom {
    return this.rooms.get(groupId) ?? this.addRoom(groupId, null);
  }

  /** Sends what waits, and brings everything that is new in any group. Throws when it did not work. */
  async sync(): Promise<void> {
    const { ask, file, groupIds } = this.parts;
    if (this.isStopped) return;
    const mine = new Set(groupIds());
    for (const id of [...this.rooms.keys(), ...this.chats.map(({ groupId }) => groupId)]) if (!mine.has(id)) this.drop(id);
    if (mine.size === 0) return;
    if (this.state.unsentCount > 0) for (const room of [...this.rooms.values()]) await room.sendWaiting();
    if (Date.now() - this.askedAt < shortestPause) return;
    const { chats } = await ask("GET", "/chats", chatsSchema);
    if (this.isStopped) return;
    this.askedAt = Date.now();
    this.chats = chats;
    file.saveChatList(chats);
    this.tell();
    for (const { groupId, change, readNumber } of chats) {
      // The groups themselves come with the plans. This one comes with the next question.
      if (!mine.has(groupId)) continue;
      const room = this.room(groupId);
      await room.sendRead(readNumber);
      const { change: known, isOver } = room.getState();
      if (!isOver && known < change) await room.catchUp();
      if (this.isStopped) return;
    }
  }
  /** Asks again with the next sync, whenever the last one was. */
  hurry(): void {
    this.askedAt = 0;
  }
  /** The internet is back. */
  wake(): void {
    this.hurry();
    for (const room of this.rooms.values()) room.wake();
  }
  stop(): void {
    this.isStopped = true;
    for (const room of this.rooms.values()) room.stop();
    this.listeners.clear();
  }

  private addRoom(groupId: string, saved: SavedChat | null): ChatRoom {
    const { ask, openLive, file, myId, onGroupChanged } = this.parts;
    const room: ChatRoom = new ChatRoom({
      groupId,
      myId,
      ask,
      openLive,
      saved,
      onGroupChanged,
      onSave: (chat) => {
        // Nothing of a group that the person has left comes back into the file.
        if (!this.isStopped && this.rooms.get(groupId) === room) file.saveChat(groupId, newestOf(chat));
      },
      onOver: () => {
        this.drop(groupId);
        onGroupChanged();
      },
    });
    this.rooms.set(groupId, room);
    room.subscribe(() => this.tell());
    return room;
  }
  private drop(groupId: string): void {
    const room = this.rooms.get(groupId);
    this.rooms.delete(groupId);
    this.chats = this.chats.filter((chat) => chat.groupId !== groupId);
    this.parts.file.saveChatList(this.chats);
    this.parts.file.forgetChat(groupId);
    // Its page still says that the chat is over.
    room?.close();
    this.tell();
  }

  private look(): ChatsState {
    const chats = this.chats.map((chat) => {
      const room = this.rooms.get(chat.groupId)?.getState();
      if (!room?.isLoaded || room.change < chat.change) return chat;
      const read = room.reads.find(({ personId }) => personId === this.parts.myId)?.number ?? chat.readNumber;
      const isNew = ({ number, kind, isDeleted, author }: (typeof room.messages)[number]) => number > read && kind !== "notice" && !isDeleted && author?.id !== this.parts.myId;
      const unread = room.messages.filter(isNew).length;
      // The phone does not have all of them when somebody was away for long.
      const isAll = !room.hasOlder || (room.messages[0]?.number ?? 0) <= read + 1;
      return { ...chat, last: room.messages.at(-1) ?? null, unread: isAll ? unread : Math.max(unread, chat.unread) };
    });
    const unsentCount = [...this.rooms.values()].reduce((sum, room) => sum + room.getState().waiting.length, 0);
    return { chats, unsentCount };
  }
  private tell(): void {
    if (this.isStopped) return;
    this.state = this.look();
    for (const listener of this.listeners) listener();
  }
}

/** What goes into the file. */
function newestOf(chat: SavedChat): SavedChat {
  if (chat.messages.length <= keptMessages) return chat;
  return { ...chat, messages: chat.messages.slice(-keptMessages), hasOlder: true };
}
