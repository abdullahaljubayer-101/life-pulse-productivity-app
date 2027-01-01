import type { Message } from "@life-pulse/shared";
import { kindOf } from "../groups/group-answers.ts";
import type { StoredMessage } from "../ports/message-repository.ts";

/** A reply only shows how the other message starts. */
const shortText = 120;

/** Named one by one, so a new column never leaves the API by accident. It is the same for every member. */
export function toMessage(message: StoredMessage): Message {
  const { kind, author, text, photo, todo, notice, person, replyTo, editedAt } = message;
  // Nobody reads the words of somebody who has deleted the account, also in the moment before they are gone.
  const isDeleted = message.deletedAt !== null || (kind !== "notice" && author === null);
  return {
    id: message.id,
    groupId: message.groupId,
    number: message.number,
    change: message.change,
    kind,
    author: author && { id: author.id, name: author.name, kind: kindOf(author.kind) },
    text: isDeleted ? "" : text,
    photo: isDeleted ? null : photo,
    todo: isDeleted || !todo ? null : { id: todo.id, title: todo.title, isDone: todo.completedAt !== null, assignee: todo.assignee },
    notice: notice && { kind: notice, person },
    replyTo:
      isDeleted || !replyTo
        ? null
        : {
            id: replyTo.id,
            author: replyTo.author,
            text: replyTo.author ? [...replyTo.text].slice(0, shortText).join("") : "",
            hasPhoto: replyTo.hasPhoto,
            isDeleted: replyTo.isDeleted || !replyTo.author,
          },
    reactions: groupReactions(message.reactions),
    createdAt: message.createdAt.toISOString(),
    editedAt: editedAt?.toISOString() ?? null,
    isDeleted,
  };
}

/** Each one once, with everybody who has chosen it. The one that came first is first. */
function groupReactions(reactions: StoredMessage["reactions"]): Message["reactions"] {
  return [...new Set(reactions.map(({ emoji }) => emoji))].map((emoji) => ({
    emoji,
    people: reactions.flatMap((one) => (one.emoji === emoji ? [one.userId] : [])),
  }));
}
