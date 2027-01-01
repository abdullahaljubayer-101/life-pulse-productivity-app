import { describe, expect, it } from "vitest";
import { blockTexts, withoutBlocked } from "../src/index.ts";
import { aGroup, aMember, aMessage } from "./fake-plans.ts";

const [rafi, imran] = [aMember("Rafi"), aMember("Imran")];
const { group } = aGroup({ others: [rafi, imran] });
const by = ({ id, name, kind }: typeof rafi) => ({ author: { id, name, kind } });
const groupId = group.id;
const quoteOf = ({ id, name }: typeof rafi) => ({ id: "first", author: { id, name }, text: "My words", hasPhoto: true, isDeleted: false });

describe("a chat without the people whom somebody has blocked", () => {
  const messages = [
    aMessage({ groupId, ...by(imran), text: "Mine", photo: { id: "photo", width: 4, height: 3 } }),
    aMessage({ groupId, ...by(rafi), text: "Yes", replyTo: quoteOf(imran), reactions: [{ emoji: "👍", people: [imran.id, rafi.id] }, { emoji: "❤️", people: [imran.id] }] }),
    aMessage({ groupId, ...by(rafi), text: "And this?", replyTo: quoteOf(rafi) }),
    aMessage({ groupId, ...by(imran), kind: "notice", text: "", notice: { kind: "left", person: null } }),
    aMessage({ groupId, author: null, text: "", isDeleted: true }),
  ];
  const chat = { messages, typing: [imran.id, rafi.id], other: 1 };
  const seen = withoutBlocked(chat, new Set([imran.id]));

  it("has no messages and photos of them, but still what has happened in the group", () => {
    expect(seen.messages.map(({ text, kind, isDeleted }) => text || (isDeleted ? "deleted" : kind))).toEqual(["Yes", "And this?", "notice", "deleted"]);
  });
  it("has no reactions of them, and does not say that they are typing", () => {
    expect(seen.messages[0]!.reactions).toEqual([{ emoji: "👍", people: [rafi.id] }]);
    expect(seen.typing).toEqual([rafi.id]);
  });
  it("hides their words in answers of other people, and nobody else's", () => {
    expect(seen.messages[0]!.replyTo).toEqual({ id: "first", author: null, text: blockTexts.hidden, hasPhoto: false, isDeleted: false });
    expect(seen.messages[1]!.replyTo).toEqual(quoteOf(rafi));
    // What has happened in the group is the only thing that still names them.
    expect(JSON.stringify(seen.messages.filter(({ kind }) => kind !== "notice"))).not.toContain(imran.id);
  });
  it("is the same as before without a block, and changes nothing of what is saved", () => {
    expect(withoutBlocked(chat, new Set())).toBe(chat);
    expect(messages[1]!.replyTo!.text).toBe("My words");
    expect(seen.other).toBe(1);
  });
});
