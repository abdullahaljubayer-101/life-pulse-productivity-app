import { describe, expect, it } from "vitest";
import {
  allUnread, chatLines, groupsByNews, lastMessageText, namesIn, noticeText, partsWithLinks, personColor, presenceText, roomNotes, shortMessage, typingText, unreadText, type Chat, type Message, type NoticeKind,
} from "../src/index.ts";
import { aGroup, aMember, aMessage, myId } from "./fake-plans.ts";

const [rafi, imran] = [aMember("Rafi"), aMember("Imran")];
const { group } = aGroup({ others: [rafi, imran] });
const nameOf = namesIn(group.members, myId);
const by = ({ id, name, kind }: typeof rafi) => ({ author: { id, name, kind } });
const me = aMember("Tisha", { id: myId });
const noon = new Date("2027-01-02T06:00:00.000Z");
const at = (minutes: number) => ({ createdAt: new Date(noon.getTime() + minutes * 60_000).toISOString() });
const linesOf = (messages: Message[], reads: { personId: string; number: number }[] = []) =>
  chatLines({ messages, waiting: [], reads }, { myId, members: group.members, timeZone: "Asia/Dhaka", now: noon });

describe("the lines of a chat", () => {
  it("put messages of one person together, and start each day with its name", () => {
    const lines = linesOf([
      aMessage({ ...by(rafi), ...at(-24 * 60) }),
      aMessage({ ...by(rafi), ...at(0) }),
      aMessage({ ...by(rafi), ...at(4) }),
      aMessage({ ...by(rafi), ...at(10) }),
      aMessage({ ...by(imran), ...at(11) }),
      aMessage({ kind: "notice", notice: { kind: "left", person: null }, ...by(imran), ...at(12) }),
      aMessage({ ...by(imran), ...at(12) }),
    ]);
    const short = lines.map((line) => (line.kind === "day" ? line.text : line.kind === "message" ? `${line.isFirst ? "first" : ""} ${line.isLast ? "last" : ""} ${line.time}` : line.kind));
    expect(short).toEqual(["Yesterday", "first last 12:00 pm", "Today", "first  12:00 pm", " last 12:04 pm", "first last 12:10 pm", "first last 12:11 pm", "notice", "first last 12:12 pm"]);
  });

  it("say who has seen the newest own message, and only there", () => {
    const mine = [aMessage({ ...by(me), number: 1 }), aMessage({ ...by(me), number: 2 }), aMessage({ ...by(me), number: 3, isDeleted: true }), aMessage({ ...by(rafi), number: 4 })];
    const seen = (...reads: [string, number][]) =>
      linesOf(mine, reads.map(([personId, number]) => ({ personId, number }))).flatMap((line) => (line.kind === "message" ? [line.seenBy] : []));
    expect(seen([myId, 4])).toEqual(["", "", "", ""]);
    expect(seen([rafi.id, 1])).toEqual(["", "", "", ""]);
    expect(seen([rafi.id, 2])).toEqual(["", "Seen by Rafi", "", ""]);
    expect(seen([rafi.id, 4], [imran.id, 2])).toEqual(["", "Seen by everybody", "", ""]);
    expect(seen([rafi.id, 4], ["somebody who has left", 4])).toEqual(["", "Seen by Rafi", "", ""]);
  });
});

describe("the words in a chat", () => {
  it("name people as they are called now, and say when an account is gone", () => {
    expect([nameOf({ id: rafi.id, name: "Old name" }), nameOf({ id: "left", name: "Sumi" }), nameOf({ id: myId, name: "Tisha" }), nameOf(null)]).toEqual(["Rafi", "Sumi", "You", "Deleted account"]);
  });

  it("tell what has happened in the group", () => {
    const say = (kind: NoticeKind, author: typeof rafi | null, person: typeof rafi | null = null, text = "") =>
      noticeText({ notice: { kind, person: person && { id: person.id, name: person.name } }, author: author && by(author).author, text }, nameOf);
    expect([
      say("made", me), say("joined", rafi), say("left", null), say("removed", rafi, me), say("removed", me, rafi), say("owner", rafi, imran), say("owner", rafi, me), say("owner", rafi),
      say("renamed", rafi, null, "Trip"), say("shared", me, null, "Bus"), say("stopped", rafi, null, "Bus"),
    ]).toEqual([
      "You have made the group", "Rafi has joined", "Deleted account has left", "Rafi has removed you", "You have removed Rafi", "Imran is the owner now", "You are the owner now", "Somebody else is the owner now",
      'Rafi has changed the name to "Trip"', 'You have shared the project "Bus"', '"Bus" is not shared any more',
    ]);
  });

  it("show the last message in one line", () => {
    const last = (fields: Partial<Message>) => lastMessageText({ last: aMessage({ ...by(rafi), ...fields }) }, nameOf);
    const photo = { id: rafi.id, width: 1, height: 1 };
    expect([last({ text: "Hi" }), last({ text: "", photo }), last({ text: "Look", photo }), last({ isDeleted: true, text: "" }), lastMessageText({ last: null }, nameOf)]).toEqual([
      "Rafi: Hi", "Rafi: Photo", "Rafi: Look", "Rafi: Deleted message", "No messages yet. Say hello.",
    ]);
    expect(last({ kind: "todo", text: "", todo: { id: rafi.id, title: "Book", isDone: false, assignee: null } })).toBe("Rafi: To-do: Book");
    expect(shortMessage({ text: "", hasPhoto: false, isDeleted: false })).toBe("To-do");
  });

  it("say who is there and who types", () => {
    expect([presenceText(group, []), presenceText(group, [rafi.id, "somebody who has left"])]).toEqual(["3 members", "3 members, 2 online"]);
    const fourth = aMember("Sumi");
    const members = [...group.members, fourth];
    expect([[], [rafi.id], [rafi.id, imran.id], [rafi.id, imran.id, fourth.id], ["unknown"]].map((typing) => typingText(typing, members))).toEqual([
      "", "Rafi is typing", "Rafi and Imran are typing", "Several people are typing", "",
    ]);
  });

  it("warn before the free services are full", () => {
    expect(roomNotes({ messages: "enough", photos: "enough" })).toEqual([]);
    expect(roomNotes({ messages: "little", photos: "none" }).map((note) => note.slice(0, 40))).toEqual(["Our free database is nearly full. Soon n", "Our free storage for photos is full, so "]);
  });
});

it("finds whole web addresses, without the point after them, and nothing that could run", () => {
  const links = (text: string) => partsWithLinks(text).flatMap((part) => (part.isLink ? [part.text] : []));
  expect(links("See https://a.example/b?c=d, (http://e.example). javascript:alert(1) www.f.example")).toEqual(["https://a.example/b?c=d", "http://e.example"]);
  for (const text of ["No link", "https://a.example", "x https://a.example/. y", ""]) expect(partsWithLinks(text).map((part) => part.text).join("")).toBe(text);
});

it("sorts groups by what has happened last, and counts what is new", () => {
  const [one, two, three] = [aGroup().group, aGroup().group, aGroup().group];
  const chat = (groupId: string, unread: number, last: Message | null): Chat => ({ groupId, unread, readNumber: 0, change: 1, last });
  const chats = [chat(one.id, 2, aMessage(at(0))), chat(two.id, 99, aMessage(at(5))), chat(three.id, 0, null)];
  expect(groupsByNews([three, one, two], chats).map(({ group: { id } }) => id)).toEqual([two.id, one.id, three.id]);
  expect(groupsByNews([one, two], []).map(({ group: { id } }) => id)).toEqual([one.id, two.id]);
  expect([allUnread(chats), unreadText(101), unreadText(99)]).toEqual([101, "99+", "99"]);
});

it("gives everybody in a group a colour of their own", () => {
  expect(new Set(group.members.map(({ id }) => personColor(id, group.members))).size).toBe(3);
  expect(personColor("somebody who has left", group.members)).toBe("habits");
});
