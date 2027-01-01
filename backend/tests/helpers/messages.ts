import { randomUUID } from "node:crypto";
import { messageSchema, messagesSchema, type Message, type Messages } from "@life-pulse/shared";
import type { NewStoredMessage } from "../../src/ports/message-repository.ts";
import type { Device } from "./devices.ts";
import { noon } from "./people.ts";

export const aMessage = (groupId: string, authorId: string, change: Partial<NewStoredMessage> = {}): NewStoredMessage => ({
  id: randomUUID(),
  groupId,
  authorId,
  kind: "text",
  text: "Hello",
  fileId: null,
  todoId: null,
  replyToId: null,
  notice: null,
  personId: null,
  createdAt: noon,
  ...change,
});

export const say = async (device: Device, groupId: string, text: string, more: object = {}): Promise<Message> =>
  messageSchema.parse((await device.send("post", `/groups/${groupId}/messages`, { text, ...more })).body);
export const read = async (device: Device, groupId: string, question = ""): Promise<Messages> =>
  messagesSchema.parse((await device.send("get", `/groups/${groupId}/messages${question}`)).body);
/** Only what people have written, and not what the app says. */
export const texts = ({ messages }: Messages): string[] => messages.flatMap(({ kind, text, isDeleted }) => (kind === "notice" ? [] : [isDeleted ? "(deleted)" : text]));
