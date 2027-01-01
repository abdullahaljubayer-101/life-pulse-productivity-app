import type { MessageRepository, Person, StoredMessage } from "../../../ports/message-repository.ts";
import type { RunStep, Store } from "../store.ts";

const keyOf = (groupId: string, userId: string) => `${groupId} ${userId}`;

export function createMemoryMessageRepository(run: RunStep): MessageRepository {
  return {
    add: (message) =>
      run((store) => {
        if (store.messages.has(message.id)) return false;
        const before = countersOf(store, message.groupId);
        const counters = { number: before.number + 1, change: before.change + 1 };
        store.messageCounters.set(message.groupId, counters);
        store.messages.set(message.id, { ...message, ...counters, editedAt: null, deletedAt: null });
        return true;
      }),

    fill: (groupId, { messages, reactions, reads }) =>
      run((store) => {
        for (const [index, message] of messages.entries()) store.messages.set(message.id, { ...message, number: index + 1, change: index + 1, editedAt: null, deletedAt: null });
        store.reactions.push(...structuredClone(reactions));
        store.messageCounters.set(groupId, { number: messages.length, change: messages.length });
        for (const { userId, number } of reads) store.reads.set(keyOf(groupId, userId), number);
      }),

    find: (groupId, id) => run((store) => listOf(store, groupId).find((one) => one.id === id) ?? null),
    listBefore: (groupId, before, limit) =>
      run((store) =>
        listOf(store, groupId)
          .filter(({ number }) => before === null || number < before)
          .slice(-limit),
      ),
    listSince: (groupId, change, limit) =>
      run((store) =>
        listOf(store, groupId)
          .filter((one) => one.change > change)
          .sort((a, b) => a.change - b.change)
          .slice(0, limit),
      ),
    stateOf: (groupId) => run((store) => stateOf(store, groupId)),
    listOwn: (userId) =>
      run((store) =>
        [...store.groupMembers.values()]
          .filter((member) => member.userId === userId)
          .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || (a.groupId < b.groupId ? -1 : 1))
          .map(({ groupId }) => {
            const readNumber = store.reads.get(keyOf(groupId, userId)) ?? 0;
            const messages = listOf(store, groupId).filter(({ kind, author }) => kind === "notice" || !store.blocks.some((one) => one.userId === userId && one.blockedId === author?.id));
            const unread = messages.filter((one) => one.number > readNumber && one.kind !== "notice" && !one.deletedAt && one.author?.id !== userId).length;
            return { groupId, ...stateOf(store, groupId), readNumber, unread, last: messages.at(-1) ?? null };
          }),
      ),

    edit: (groupId, id, text, now) =>
      run((store) => {
        Object.assign(store.messages.get(id)!, { text, editedAt: now });
        touch(store, groupId, [id, ...repliesTo(store, [id])]);
      }),
    empty: (groupId, ids, now) => run((store) => empty(store, groupId, ids, now)),
    react: (groupId, id, userId, emoji, isOn) =>
      run((store) => {
        const others = store.reactions.filter((one) => one.messageId !== id || one.userId !== userId || one.emoji !== emoji);
        if (others.length < store.reactions.length === isOn) return false;
        store.reactions = isOn ? [...others, { messageId: id, userId, emoji }] : others;
        touch(store, groupId, [id]);
        return true;
      }),
    touchCards: (groupId, about) =>
      run((store) => {
        const isMeant = (id: string | null) => {
          const todo = store.todos.get(id ?? "");
          if (!todo) return false;
          return "todoId" in about ? todo.id === about.todoId : "projectId" in about ? todo.projectId === about.projectId : todo.assigneeId === about.assigneeId;
        };
        const ids = [...store.messages.values()].filter((one) => one.groupId === groupId && isMeant(one.todoId)).map(({ id }) => id);
        touch(store, groupId, ids);
        return ids.length > 0;
      }),

    setRead: (groupId, userId, number) =>
      run(({ groupMembers, reads }) => {
        const key = keyOf(groupId, userId);
        if (!groupMembers.has(key) || (reads.get(key) ?? 0) >= number) return false;
        reads.set(key, number);
        return true;
      }),
    listReads: (groupId) =>
      run(({ groupMembers, reads }) =>
        [...groupMembers.values()]
          .filter((member) => member.groupId === groupId)
          .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || (a.userId < b.userId ? -1 : 1))
          .map(({ userId }) => ({ userId, number: reads.get(keyOf(groupId, userId)) ?? 0 })),
      ),

    listFull: (most) =>
      run((store) =>
        [...new Set([...store.messages.values()].map(({ groupId }) => groupId))]
          .filter((groupId) => listOf(store, groupId).length > most.messages || listOf(store, groupId).filter(({ photo }) => photo).length > most.photos)
          .sort(),
      ),
    trim: (groupId, most) =>
      run((store) => {
        const newestFirst = [...store.messages.values()].filter((one) => one.groupId === groupId).sort((a, b) => b.number - a.number);
        const old = newestFirst.slice(most.messages);
        const ids = old.map(({ id }) => id);
        const answers = repliesTo(store, ids).filter((id) => !ids.includes(id));
        for (const { id, fileId } of old) {
          removeFile(store, fileId);
          store.messages.delete(id);
        }
        store.reactions = store.reactions.filter(({ messageId }) => !ids.includes(messageId));
        for (const id of answers) store.messages.get(id)!.replyToId = null;
        touch(store, groupId, answers);

        const photos = newestFirst.slice(0, most.messages).filter(({ fileId }) => store.files.has(fileId ?? "")).slice(most.photos);
        const toPhotos = repliesTo(store, photos.map(({ id }) => id));
        for (const message of photos) {
          removeFile(store, message.fileId);
          message.fileId = null;
          if (message.text === "") for (const id of repliesTo(store, [message.id])) store.messages.get(id)!.replyToId = null;
        }
        touch(store, groupId, [...new Set([...photos.map(({ id }) => id), ...toPhotos])]);
        return old.length + photos.length;
      }),

    listOfAuthor: (groupId, userId) => run((store) => listOf(store, groupId).filter(({ author, kind, deletedAt }) => author?.id === userId && kind !== "notice" && !deletedAt)),
    forgetPerson: (groupId, userId, now) =>
      run((store) => {
        const messages = [...store.messages.values()].filter((one) => one.groupId === groupId);
        empty(store, groupId, messages.filter((one) => one.authorId === userId && one.kind !== "notice").map(({ id }) => id), now);
        const ids = messages.map(({ id }) => id);
        const reacted = store.reactions.filter((one) => one.userId === userId && ids.includes(one.messageId));
        store.reactions = store.reactions.filter((one) => !reacted.includes(one));
        const named = messages.filter((one) => one.authorId === userId || one.personId === userId);
        for (const one of named) {
          if (one.authorId === userId) one.authorId = null;
          if (one.personId === userId) one.personId = null;
        }
        touch(store, groupId, [...reacted.map(({ messageId }) => messageId), ...named.map(({ id }) => id)]);
      }),
    listGroupsWith: (userId) =>
      run(({ messages, reactions }) => {
        const reacted = reactions.filter((one) => one.userId === userId).map(({ messageId }) => messageId);
        const found = [...messages.values()].filter((one) => one.authorId === userId || one.personId === userId || reacted.includes(one.id));
        return [...new Set(found.map(({ groupId }) => groupId))].sort();
      }),
  };
}

const countersOf = (store: Store, groupId: string) => store.messageCounters.get(groupId) ?? { number: 0, change: 0 };
function stateOf(store: Store, groupId: string) {
  const { number, change } = countersOf(store, groupId);
  return { number, change, firstNumber: listOf(store, groupId)[0]?.number ?? number + 1 };
}
const repliesTo = ({ messages }: Store, ids: string[]) => [...messages.values()].filter(({ replyToId }) => replyToId && ids.includes(replyToId)).map(({ id }) => id);

function removeFile(store: Store, id: string | null, now = new Date()): void {
  const file = store.files.get(id ?? "");
  if (!file) return;
  store.files.delete(file.id);
  store.filesToRemove.set(file.storageKey, now);
}

function empty(store: Store, groupId: string, ids: string[], now: Date): void {
  const found = ids.filter((id) => store.messages.get(id)?.groupId === groupId && !store.messages.get(id)!.deletedAt);
  for (const id of found) {
    const message = store.messages.get(id)!;
    removeFile(store, message.fileId, now);
    Object.assign(message, { text: "", fileId: null, todoId: null, replyToId: null, deletedAt: now });
  }
  store.reactions = store.reactions.filter(({ messageId }) => !found.includes(messageId));
  touch(store, groupId, [...found, ...repliesTo(store, found)]);
}

function touch(store: Store, groupId: string, ids: string[]): void {
  const counters = { ...countersOf(store, groupId) };
  const inOrder = [...new Set(ids)].map((id) => store.messages.get(id)!).sort((a, b) => a.number - b.number);
  for (const message of inOrder) message.change = counters.change += 1;
  store.messageCounters.set(groupId, counters);
}

/** All messages of a group with everything that stands next to them, the oldest first. */
function listOf({ messages, users, files, todos, reactions }: Store, groupId: string): StoredMessage[] {
  const person = (id: string | null): Person | null => {
    const user = users.get(id ?? "");
    return user ? { id: user.id, name: user.name } : null;
  };
  return [...messages.values()]
    .filter((one) => one.groupId === groupId)
    .sort((a, b) => a.number - b.number)
    .map(({ authorId, personId, fileId, todoId, replyToId, ...message }) => {
      const author = users.get(authorId ?? "");
      const file = files.get(fileId ?? "");
      const todo = todos.get(todoId ?? "");
      const first = messages.get(replyToId ?? "");
      return structuredClone({
        ...message,
        author: author ? { id: author.id, name: author.name, kind: author.kind } : null,
        person: person(personId),
        photo: file ? { id: file.id, width: file.width, height: file.height } : null,
        todo: todo?.ownerId === groupId ? { id: todo.id, title: todo.title, completedAt: todo.completedAt, assignee: person(todo.assigneeId) } : null,
        replyTo: first ? { id: first.id, author: person(first.authorId), text: first.text, hasPhoto: first.fileId !== null, isDeleted: first.deletedAt !== null } : null,
        reactions: reactions.flatMap(({ messageId, userId, emoji }) => (messageId === message.id ? [{ emoji, userId }] : [])),
      });
    });
}
