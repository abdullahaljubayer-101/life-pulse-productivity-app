import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { liveTimes, mayAnswerMessage, mayDeleteMessage, mayEditMessage, tooLateToEdit, type Blocked, type Chat, type Message, type Messages, type NewMessage, type NewPhoto, type PhotoLink, type ReactionEmoji, type Seen } from "@life-pulse/shared";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { chatLinkSeconds, FilesService } from "../files/files.service.ts";
import { noGroup } from "../groups/group-role.guard.ts";
import { LiveService, type Sender } from "../live/live.service.ts";
import { FreeRoom } from "../limits/free-room.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { StoredFile } from "../ports/file-repository.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import type { StoredMessage } from "../ports/message-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { toMessage } from "./chat-answers.ts";
import { sampleReply } from "./sample-replies.ts";

/** So that one answer stays small, also on a slow connection. */
const mostAtOnce = 50;
const mostChangesAtOnce = 200;

/** Messages of a group. Each one goes to the database first, so it is never lost. */
@Injectable()
export class ChatService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly live: LiveService,
    private readonly room: FreeRoom,
    private readonly files: FilesService,
  ) {}

  /** One line for each group of this person, without the people whom they have blocked. */
  async list(user: User): Promise<{ chats: Chat[]; blocked: Blocked[] }> {
    const { messages, blocks } = this.database.repositories;
    const [own, blocked] = await Promise.all([messages.listOwn(user.id), blocks.list(user.id)]);
    const chats = own.map(({ groupId, unread, readNumber, change, last }) => ({ groupId, unread, readNumber, change, last: last && toMessage(last) }));
    return { chats, blocked };
  }

  /** One part of the past, from the newest to the oldest. */
  async listBefore({ id }: OwnGroup, before: number | null): Promise<Messages> {
    const { messages } = this.database.repositories;
    // First this, so a message that comes now is in the next question again, and not lost.
    const { change, firstNumber } = await messages.stateOf(id);
    const found = await messages.listBefore(id, before, mostAtOnce);
    return { messages: found.map(toMessage), change, firstNumber, hasMore: (found[0]?.number ?? firstNumber) > firstNumber };
  }

  /** Everything that is new or was changed since then. */
  async listSince({ id }: OwnGroup, since: number): Promise<Messages> {
    const { messages } = this.database.repositories;
    const { firstNumber } = await messages.stateOf(id);
    const found = await messages.listSince(id, since, mostChangesAtOnce + 1);
    const part = found.slice(0, mostChangesAtOnce);
    return { messages: part.map(toMessage), change: part.at(-1)?.change ?? since, firstNumber, hasMore: found.length > part.length };
  }

  async send(user: User, group: OwnGroup, input: NewMessage, network: string): Promise<Message> {
    await this.limiter.take(limits.changes, user.id);
    await this.room.requireRoomForMessage();
    return this.write(user, group, input, network, null);
  }

  async sendPhoto(user: User, group: OwnGroup, { id = randomUUID(), text, replyToId }: NewPhoto, file: Uint8Array, network: string): Promise<Message> {
    await this.limiter.take(limits.changes, user.id);
    await this.room.requireRoomForMessage();
    // Sent again after a lost answer, it should not count and not be stored a second time.
    const isKnown = (await this.database.repositories.messages.find(group.id, id)) !== null;
    const photo = isKnown ? null : await this.files.upload(user, file, network, group.id, "whole");
    return this.write(user, group, { id, text, replyToId: replyToId ?? null, todoId: null }, network, photo);
  }

  /** The address of a photo in this chat. It opens the photo for everybody who has it, so it works for only some minutes. */
  async linkToPhoto({ id }: OwnGroup, photoId: string): Promise<PhotoLink> {
    const now = Date.now();
    const url = await this.files.linkTo(id, photoId, chatLinkSeconds);
    if (!url) throw notHere("photo");
    return { url, expiresAt: new Date(now + chatLinkSeconds * 1000).toISOString() };
  }

  private write(user: User, group: OwnGroup, { id = randomUUID(), text, replyToId, todoId }: NewMessage, network: string, photo: StoredFile | null): Promise<Message> {
    return this.change({ user, network }, group.id, async (own) => {
      const known = await own.messages.find(group.id, id);
      // The answer to the first try got lost, so the app sends it again.
      if (known) {
        if (known.author?.id !== user.id) throw notHere("message");
        return known;
      }
      await this.countMessage(own, user, network);
      if (todoId && !(await own.todos.find(group.id, todoId))) throw fieldError("todoId", "This to-do is not in the group any more.");
      if (photo) await own.files.add(photo);
      const first = replyToId ? await own.messages.find(group.id, replyToId) : null;
      const isNew = await own.messages.add({
        id,
        groupId: group.id,
        authorId: user.id,
        kind: todoId ? "todo" : "text",
        text,
        fileId: photo?.id ?? null,
        todoId,
        // Somebody can have deleted the other message in the meantime. What was written still counts.
        replyToId: first && mayAnswerMessage({ ...first, isDeleted: first.deletedAt !== null }) ? first.id : null,
        notice: null,
        personId: null,
        createdAt: new Date(),
      });
      // The id belongs to a message of another group.
      if (!isNew) throw notHere("message");
      const message = await find(own, group.id, id);
      await own.messages.setRead(group.id, user.id, message.number);
      return message;
    });
  }

  /**
   * The next ready-made answer in a sample group, or nothing. An app asks for it some seconds after a message, so no
   * server has to wait. Each message gets one at most, and with a guest in the group the real people talk alone.
   */
  async answerAsSample(user: User, group: OwnGroup, network: string): Promise<Message | null> {
    if (!group.isSample) throw new AppError("not_allowed", "Nobody in this group sends ready-made answers.");
    await this.limiter.take(limits.changes, user.id);
    const id = randomUUID();
    const message = await this.change({ user, network }, group.id, async (own) => {
      const members = await own.groups.listMembers([group.id]);
      const people = members.filter(({ kind }) => kind === "sample");
      const [last] = (await own.messages.listBefore(group.id, null, 1)).slice(-1);
      const isForSample = last && last.kind !== "notice" && !last.deletedAt && last.author !== null && last.author.kind !== "sample";
      if (!isForSample || people.length === 0 || members.length - people.length > 1) return null;
      await this.countMessage(own, user, network);
      const { by, text } = sampleReply(last, people);
      await own.messages.add({ id, groupId: group.id, authorId: by.userId, kind: "text", text, fileId: null, todoId: null, replyToId: null, notice: null, personId: null, createdAt: new Date() });
      for (const { userId } of people) await own.messages.setRead(group.id, userId, last.number + 1);
      return find(own, group.id, id);
    });
    return message;
  }

  async edit(user: User, group: OwnGroup, id: string, text: string, network: string): Promise<Message> {
    await this.limiter.take(limits.changes, user.id);
    return this.change({ user, network }, group.id, async (own) => {
      const message = await find(own, group.id, id);
      if (message.author?.id !== user.id || message.kind !== "text") throw new AppError("not_allowed", "You can only change your own messages.");
      if (message.deletedAt) throw notHere("message");
      if (message.text === text) return message;
      if (!mayEditMessage(toMessage(message), user.id, new Date())) throw tooLateToEdit();
      await own.messages.edit(group.id, id, text, new Date());
      return find(own, group.id, id);
    });
  }

  async remove(user: User, group: OwnGroup, id: string, network: string): Promise<Message> {
    await this.limiter.take(limits.changes, user.id);
    return this.change({ user, network }, group.id, async (own, { role }) => {
      const message = await find(own, group.id, id);
      if (message.deletedAt) return message;
      if (!mayDeleteMessage(toMessage(message), { personId: user.id, isGroupOwner: role === "owner" })) {
        throw new AppError("not_allowed", "Only who has written this message and the owner of the group can delete it.");
      }
      await own.messages.empty(group.id, [id], new Date());
      return find(own, group.id, id);
    }).finally(() => this.files.cleanUpSoon());
  }

  async react(user: User, group: OwnGroup, id: string, emoji: ReactionEmoji, isOn: boolean, network: string): Promise<Message> {
    await this.limiter.take(limits.changes, user.id);
    return this.change({ user, network }, group.id, async (own) => {
      const message = await find(own, group.id, id);
      if (!mayAnswerMessage(toMessage(message))) throw notHere("message");
      await own.messages.react(group.id, id, user.id, emoji, isOn);
      return find(own, group.id, id);
    });
  }

  /** Everything up to this number is not new any more. */
  async read(user: User, { id }: OwnGroup, wanted: number, network: string): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    const { messages } = this.database.repositories;
    const number = Math.min(wanted, (await messages.stateOf(id)).number);
    if (await messages.setRead(id, user.id, number)) this.live.tell({ user, network }, id, "read", { personId: user.id, number });
  }

  /** Somebody has the chat on the screen. The answer has everything that the live channel could have lost. */
  async seen(user: User, { id }: OwnGroup): Promise<Seen> {
    await this.limiter.take(limits.changes, user.id);
    const { groups, messages } = this.database.repositories;
    const now = Date.now();
    await groups.setSeen(id, user.id, new Date(now));
    const seen = await groups.listSeen(id, new Date(now - liveTimes.away * 1000));
    return {
      online: seen.filter((one) => one !== user.id),
      reads: (await messages.listReads(id)).map(({ userId, number }) => ({ personId: userId, number })),
      change: (await messages.stateOf(id)).change,
      isLive: await this.live.hasRoomFor(user),
      room: await this.room.left(),
    };
  }
  async typing(user: User, { id }: OwnGroup, network: string): Promise<void> {
    if (await this.limiter.hasRoom(limits.typing, 1, user.id, id)) this.live.tell({ user, network }, id, "typing", { personId: user.id });
  }

  /** Looks inside the transaction if the person is still a member, because that can have changed a moment ago. */
  private async change<Result extends StoredMessage | null>(from: Sender, groupId: string, work: (own: Repositories, group: OwnGroup) => Promise<Result>): Promise<Message | (Result & null)> {
    const { message, isNew, last } = await this.database.change(groupId, async (own) => {
      const group = await own.groups.findOwn(from.user.id, groupId);
      if (!group) throw noGroup();
      const before = await own.messages.stateOf(groupId);
      const changed = await work(own, group);
      const message = changed && toMessage(changed);
      const { change } = await own.messages.stateOf(groupId);
      return { message, last: change, isNew: change > before.change };
    });
    if (isNew) this.live.tell(from, groupId, "message", { message, last });
    return message;
  }

  /** Inside the transaction, so a message that is sent twice or refused does not count. */
  private async countMessage(own: Repositories, { id, visitId }: User, network: string): Promise<void> {
    await this.limiter.takeIn(own, limits.messagesOfEverybody);
    if (!visitId) return this.limiter.takeIn(own, limits.messagesOfPerson, id);
    await this.limiter.takeIn(own, limits.messagesOfVisit, visitId);
    await this.limiter.takeIn(own, limits.messagesOfDemoNetwork, network);
  }
}

async function find({ messages }: Repositories, groupId: string, id: string): Promise<StoredMessage> {
  const message = await messages.find(groupId, id);
  if (!message) throw notHere("message");
  return message;
}
