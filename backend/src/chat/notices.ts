import { randomUUID } from "node:crypto";
import type { NoticeKind } from "@life-pulse/shared";
import type { Repositories } from "../ports/database.ts";

interface Notice {
  kind: NoticeKind;
  /** Who did it. */
  byId: string;
  /** To whom. */
  personId?: string;
  /** The name of the group or the project. */
  text?: string;
}

/** What the app itself says in a chat, like "Rafi has joined". Only in the transaction that does it, so both are there or none. */
export async function addNotice({ messages }: Pick<Repositories, "messages">, groupId: string, { kind, byId, personId = undefined, text = "" }: Notice): Promise<void> {
  await messages.add({
    id: randomUUID(),
    groupId,
    authorId: byId,
    kind: "notice",
    text,
    fileId: null,
    todoId: null,
    replyToId: null,
    notice: kind,
    personId: personId ?? null,
    createdAt: new Date(),
  });
}
