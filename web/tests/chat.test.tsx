import type { LiveListener, Message, OpenLive, Seen } from "@life-pulse/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aGroup, aMember, aMessage, aProject, aTodo, myId } from "../../shared/tests/fake-plans.ts";
import { heading, press, type } from "./helpers.ts";
import { fakeApi, held, never, ok, openApp, refused, tisha } from "./open-app.tsx";

const live = vi.hoisted(() => ({ listener: null as LiveListener | null, isClosed: false }));
vi.mock("../src/features/chat/live.ts", () => ({
  openLive: ((_live, listener) => {
    Object.assign(live, { listener, isClosed: false });
    queueMicrotask(listener.onOpen);
    return { renew: vi.fn(), close: () => (live.isClosed = true) };
  }) satisfies OpenLive,
}));
vi.mock("../src/features/settings/shrink-photo.ts", () => ({ shrinkPhoto: (file: File) => Promise.resolve(file) }));

beforeEach(() => {
  Object.assign(URL, { createObjectURL: () => "blob:photo", revokeObjectURL: () => undefined });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const [rafi, imran] = [aMember("Rafi"), aMember("Imran", { kind: "sample" })];
function start({ isOwner = true, others = [rafi, imran] } = {}) {
  const api = fakeApi(tisha);
  const page = aGroup({ isOwner, others });
  api.plans.groups = [page];
  const { id } = page.group;
  return { api, plans: api.plans, id, say: (author: typeof rafi, text: string, fields?: Partial<Message>) => api.plans.say(id, author, text, fields) };
}
const me = aMember("Tisha", { id: myId });
const openChat = (id: string) => openApp(`/groups/${id}/chat`);
const sentTo = (api: ReturnType<typeof fakeApi>, route: RegExp) => api.sent.filter((one) => route.test(one.route));
const lineOf = (text: string) => screen.getByText(text).closest("li")!;
const openActions = async (text: string) => {
  await screen.findByText(text);
  fireEvent.click(within(lineOf(text)).getByRole("button", { name: /^More for/ }));
  return within(screen.getByRole("group", { name: "What to do with the message" }));
};
const write = (text: string) => {
  type("Message", text);
  press("Send");
};

describe("the chat of a group", () => {
  it("is where the group opens, and shows who has written what", async () => {
    const { id, say, plans } = start();
    say(rafi, "", { kind: "notice", notice: { kind: "joined", person: null } });
    say(rafi, "I found a bus");
    say(me, "Nice! See https://bus.example/cox.");
    plans.reads = [{ groupId: id, personId: rafi.id, number: 3 }];
    await openApp("/groups");
    fireEvent.click(await screen.findByRole("link", { name: /Weekend Team.*3 members.*You: Nice!/ }));
    await heading("Weekend Team");
    expect(await screen.findByText("Rafi has joined")).toBeTruthy();
    expect(screen.getByText("Today")).toBeTruthy();
    expect(within(lineOf("I found a bus")).getByText("Rafi")).toBeTruthy();
    const link = screen.getByRole("link", { name: "https://bus.example/cox" });
    expect([link.getAttribute("href"), link.getAttribute("rel")]).toEqual(["https://bus.example/cox", "noopener noreferrer nofollow"]);
    expect(await screen.findByText(/Seen by Rafi$/)).toBeTruthy();
  });

  it("sends with Enter or the button, shows it at once, and sends nothing empty", async () => {
    const { api, id } = start();
    const { answer, waiting } = held();
    await openChat(id);
    expect(await screen.findByText("No messages yet. Say hello.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send" })).toHaveProperty("disabled", true);
    api.routes[`POST /groups/${id}/messages`] = answer;
    write("Hello <b>all</b>");
    expect(await screen.findByText("Sending")).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("");
    type("Message", "And more");
    fireEvent.keyDown(screen.getByLabelText("Message"), { key: "Enter", shiftKey: true });
    fireEvent.keyDown(screen.getByLabelText("Message"), { key: "Enter" });
    await waitFor(() => expect(waiting).toHaveLength(1));
    delete api.routes[`POST /groups/${id}/messages`];
    waiting[0]!.go((body) => Response.json(api.plans.answer(`POST /groups/${id}/messages`, body as Record<string, unknown>)));
    await waitFor(() => expect(screen.queryByText("Sending")).toBeNull());
    expect(api.plans.messages.map(({ text }) => text)).toEqual(["Hello <b>all</b>", "And more"]);
    expect(screen.getAllByText("Hello <b>all</b>")).toHaveLength(1);
  });

  it("keeps a message without internet and sends it later, and one that is refused waits for the person", async () => {
    const { api, id } = start();
    await openChat(id);
    await screen.findByText(/Say hello/);
    api.routes[`POST /groups/${id}/messages`] = () => Promise.reject(new TypeError("offline"));
    api.routes[`GET /groups/${id}/messages?since=0`] = () => Promise.reject(new TypeError("offline"));
    // The browser itself knows it too, and the field is free for the next message all the same.
    fireEvent(window, new Event("offline"));
    write("Later");
    expect(await screen.findByText("Waits for the internet")).toBeTruthy();
    expect(screen.getByText(/^No connection to the server/)).toBeTruthy();
    api.routes[`POST /groups/${id}/messages`] = refused(429, "too_many_requests", "You have sent many messages today.");
    fireEvent(window, new Event("online"));
    expect(await screen.findByText("You have sent many messages today.")).toBeTruthy();
    delete api.routes[`POST /groups/${id}/messages`];
    press("Try again");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).toBeNull());
    expect(api.plans.messages.map(({ text }) => text)).toEqual(["Later"]);
  });

  it("answers, reacts, changes and deletes", async () => {
    const { api, id, say } = start({ isOwner: false });
    const first = say(rafi, "Who comes?");
    const mine = say(me, "I come");
    await openChat(id);
    let actions = await openActions("Who comes?");
    for (const name of ["Change", "Delete"]) expect(actions.queryByRole("button", { name })).toBeNull();
    fireEvent.click(actions.getByRole("button", { name: "React with 🎉" }));
    expect(await screen.findByRole("button", { name: "🎉 1, You", pressed: true })).toBeTruthy();
    press("🎉 1, You");
    await waitFor(() => expect(screen.queryByRole("list", { name: "Reactions" })).toBeNull());

    actions = await openActions("Who comes?");
    fireEvent.click(actions.getByRole("button", { name: "Answer" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Message"));
    expect(screen.getByText("Answer to Rafi")).toBeTruthy();
    write("Me too");
    await waitFor(() => expect(sentTo(api, /messages$/)[0]?.body).toMatchObject({ text: "Me too", replyToId: first.id, todoId: null }));
    expect(within(lineOf("Me too")).getByText("Who comes?")).toBeTruthy();
    expect(screen.queryByText("Answer to Rafi")).toBeNull();

    actions = await openActions("I come");
    fireEvent.click(actions.getByRole("button", { name: "Change" }));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("I come");
    type("Message", "I come later");
    press("Save");
    expect(await screen.findByText("I come later")).toBeTruthy();
    expect(within(lineOf("I come later")).getByText(/changed/)).toBeTruthy();

    actions = await openActions("I come later");
    fireEvent.click(actions.getByRole("button", { name: "Delete" }));
    expect(sentTo(api, /^DELETE .*messages/)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Delete the message" }));
    expect(await screen.findByText("Deleted message")).toBeTruthy();
    expect(sentTo(api, /^DELETE .*messages/).at(-1)!.route).toBe(`DELETE /groups/${id}/messages/${mine.id}`);
  });

  it("lets the owner delete every message, and nobody change one of yesterday", async () => {
    const { id, say } = start();
    say(rafi, "Spam");
    say(me, "Old", { createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString() });
    await openChat(id);
    expect((await openActions("Spam")).getByRole("button", { name: "Delete" })).toBeTruthy();
    const old = await openActions("Old");
    expect([old.queryByRole("button", { name: "Change" }), old.getByRole("button", { name: "Delete" })]).toEqual([null, expect.anything()]);
  });

  it("sends a photo with words, shows it, and says when it did not work", async () => {
    const { api, id, say } = start();
    say(rafi, "", { photo: { id: "1b4e28ba-2fa1-4d2e-8f00-000000000001", width: 800, height: 600 } });
    await openChat(id);
    expect((await screen.findByAltText("Photo of Rafi")).getAttribute("src")).toMatch(/^https:\/\/project\.supabase\.co\//);
    fireEvent.change(screen.getByLabelText("Photo"), { target: { files: [new File(["x"], "me.png", { type: "image/png" })] } });
    expect(screen.getByAltText("The photo that you have chosen")).toBeTruthy();
    const { answer, waiting } = held();
    api.routes[`POST /groups/${id}/photos`] = answer;
    write("The hotel");
    expect(await screen.findByText("Sending the photo")).toBeTruthy();
    await waitFor(() => expect(waiting).toHaveLength(1));
    waiting[0]!.go(refused(429, "too_many_requests", "You have sent 30 photos today."));
    expect(await screen.findByText("You have sent 30 photos today.")).toBeTruthy();
    api.routes[`POST /groups/${id}/photos`] = ok(aMessage({ groupId: id, number: 2, change: 2, author: { id: myId, name: "Tisha", kind: "person" }, text: "The hotel", photo: { id: "1b4e28ba-2fa1-4d2e-8f00-000000000002", width: 4, height: 3 } }));
    press("Send");
    expect(await screen.findByAltText("Photo of you")).toBeTruthy();
    const [one, two] = sentTo(api, /photos$/).map(({ body }) => body as FormData);
    expect([one!.get("text"), two!.get("text"), two!.get("id")]).toEqual(["The hotel", "The hotel", one!.get("id")]);
  });

  it("shows a to-do as a card, and it can be done right there", async () => {
    const { api, plans, id } = start();
    const group = { id, name: "Weekend Team" };
    const project = aProject({ name: "Trip", group, sharedBy: { id: myId, name: "Tisha" } });
    plans.projects = [project, aProject({ name: "My own" })];
    plans.todos = [aTodo({ title: "Book the seats", project, group, assignee: { id: rafi.id, name: "Rafi" } }), aTodo({ title: "Secret" })];
    await openChat(id);
    await screen.findByText(/Say hello/);
    press("Send a to-do");
    const picker = within(screen.getByRole("region", { name: "Send a to-do" }));
    fireEvent.click(await picker.findByRole("button", { name: /Book the seats/ }));
    expect(screen.queryByText("Secret")).toBeNull();
    expect(await screen.findByText("To-do for Rafi")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe(`/todos/${plans.todos[0]!.id}`);
    press("Mark done");
    await waitFor(() => expect(sentTo(api, /done$/)).toHaveLength(1));
  });

  it("loads the past with a button, and tells how far the person has read", async () => {
    const { api, id, say } = start();
    for (let number = 1; number <= 60; number++) say(rafi, `m${number}`);
    await openChat(id);
    expect(await screen.findByText("m60")).toBeTruthy();
    expect(screen.queryByText("m1")).toBeNull();
    press("Show older messages");
    expect(await screen.findByText("m1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show older messages" })).toBeNull();
    expect(sentTo(api, /read$/).map(({ body }) => body)).toEqual([{ number: 60 }]);
  });

  it("says at its start that older messages and photos were deleted to make room", async () => {
    const { id, say, plans } = start();
    for (let number = 1; number <= 3; number++) say(rafi, `m${number}`);
    say(rafi, "");
    plans.messages.splice(0, 2);
    await openChat(id);
    expect(await screen.findByText("This is the start. A chat keeps its newest 2,000 messages and 200 photos.")).toBeTruthy();
    expect(screen.getByText("This photo was deleted to make room for new ones.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "More for the message of Rafi: Photo" })).toBeTruthy();
  });

  it("says what is wrong when nothing comes, and tries again", async () => {
    const { api, id, say } = start();
    say(rafi, "Hello");
    const route = `GET /groups/${id}/messages`;
    api.routes[route] = refused(500, "internal_error", "The server has a problem.");
    await openChat(id);
    expect(await screen.findByText("The messages could not be loaded")).toBeTruthy();
    delete api.routes[route];
    press("Try again");
    expect(await screen.findByText("Hello")).toBeTruthy();
  });

  it("says when the free database or storage is nearly full", async () => {
    const { plans, id } = start();
    plans.room = { messages: "little", photos: "none" };
    await openChat(id);
    expect(await screen.findByText(/^Our free database is nearly full/)).toBeTruthy();
    expect(screen.getByText(/^Our free storage for photos is full/)).toBeTruthy();
    expect(screen.getByText(/^Live messages are off right now/)).toBeTruthy();
  });

  it("is over for somebody who was removed", async () => {
    const { api, id, say } = start({ isOwner: false });
    say(rafi, "Hello");
    await openChat(id);
    await screen.findByText("Hello");
    api.routes[`POST /groups/${id}/messages`] = refused(404, "not_found", "This group does not exist.");
    api.routes[`GET /groups/${id}/messages?since=1`] = refused(404, "not_found", "This group does not exist.");
    write("Still there?");
    expect(await screen.findByText("This chat is over for you")).toBeTruthy();
    expect(screen.queryByText("Hello")).toBeNull();
  });
});

describe("a live chat", () => {
  async function startLive() {
    const all = start();
    const { api, id } = all;
    const seen: Seen = { online: [rafi.id], reads: [], change: 0, isLive: true, room: { messages: "enough", photos: "enough" } };
    api.routes[`POST /groups/${id}/seen`] = () => Response.json({ ...seen, change: api.plans.messages.length });
    api.routes[`POST /groups/${id}/channel`] = ok({
      live: { url: "https://project.supabase.co", key: "k", channel: "life-pulse:x", token: "t", expiresAt: new Date(Date.now() + 600_000).toISOString() },
    });
    all.say(rafi, "Hello");
    const app = await openChat(id);
    await screen.findByText("Hello");
    await waitFor(() => expect(live.listener).not.toBeNull());
    await waitFor(() => expect(screen.getByText("3 members, 2 online")).toBeTruthy());
    const hear = (event: string, data: object) => act(() => live.listener!.onEvent(event, data));
    return { ...all, ...app, hear };
  }

  it("shows new messages, who types and who has read, without asking", async () => {
    const { api, say, hear } = await startLive();
    hear("typing", { personId: rafi.id });
    expect(screen.getByText("Rafi is typing")).toBeTruthy();
    const message = say(rafi, "Are you there?");
    hear("message", { message, last: 2 });
    expect(await screen.findByText("Are you there?")).toBeTruthy();
    expect(screen.queryByText("Rafi is typing")).toBeNull();
    await waitFor(() => expect(sentTo(api, /read$/).at(-1)?.body).toEqual({ number: 2 }));
    type("Message", "Y");
    type("Message", "Ye");
    await waitFor(() => expect(sentTo(api, /typing$/)).toHaveLength(1));
    hear("something new", { from: "a newer API" });
  });

  it("says of nobody that they are online while there is no internet", async () => {
    const { api, id } = await startLive();
    api.routes[`POST /groups/${id}/messages`] = () => Promise.reject(new TypeError("offline"));
    write("Later");
    expect(await screen.findByText("Waits for the internet")).toBeTruthy();
    expect(screen.queryByText("3 members, 2 online")).toBeNull();
    expect(screen.getByText("3 members")).toBeTruthy();
  });

  it("hears nothing on another page or behind another tab", async () => {
    const { hear, say } = await startLive();
    const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(live.isClosed).toBe(true);
    hear("message", { message: say(rafi, "Behind"), last: 2 });
    expect(screen.queryByText("Behind")).toBeNull();
    visible.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(await screen.findByText("Behind")).toBeTruthy();
    visible.mockRestore();
  });

  it("is forgotten after the log-out", async () => {
    const { api, id } = await startLive();
    fireEvent.click(screen.getByRole("link", { name: /Settings/ }));
    await heading("Settings");
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(api.profile).toBeNull());
    await heading("Life Pulse");
    expect(live.isClosed).toBe(true);
    api.profile = tisha;
    api.plans.messages = [];
    await openChat(id);
    expect(await screen.findByText(/Say hello/)).toBeTruthy();
  });
});

describe("new messages", () => {
  it("show as a number in the menu, on Groups and on Home, until the chat is read", async () => {
    const { id, say } = start();
    say(rafi, "One");
    say(rafi, "Two");
    await openApp("/home");
    expect(await screen.findByText("Rafi: Two")).toBeTruthy();
    expect(screen.getAllByText(/2 new messages/).length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("link", { name: "Weekend Team" }));
    await screen.findByText("Two");
    await waitFor(() => expect(screen.queryByText(/2 new messages/)).toBeNull());
    fireEvent.click(screen.getAllByRole("link", { name: "Groups" })[0]!);
    expect(await screen.findByText("Rafi: Two")).toBeTruthy();
    expect(screen.queryByText(/new message/)).toBeNull();
    expect(id).toBeTruthy();
  });

  it("do not keep the other pages waiting", async () => {
    const { api } = start();
    api.routes["GET /chats"] = never;
    await openApp("/groups");
    expect(await screen.findByRole("link", { name: /Weekend Team/ })).toBeTruthy();
  });
});

describe("blocking and reporting", () => {
  it("hides everything of a person, in answers and reactions too, until it is taken back in the settings", async () => {
    const { api, id, say } = start();
    const first = say(imran, "Bad words");
    say(rafi, "Stop it", { replyTo: { id: first.id, author: first.author, text: first.text, hasPhoto: false, isDeleted: false }, reactions: [{ emoji: "👍", people: [imran.id] }] });
    await openChat(id);
    fireEvent.click(await screen.findByRole("button", { name: "More for the message of Imran: Bad words" }));
    press("Block Imran");
    expect(screen.getByText(/^You do not see messages, photos and reactions of Imran any more/)).toBeTruthy();
    press("Block Imran");
    expect(await screen.findByText("You have blocked Imran. You can take it back in the settings.")).toBeTruthy();
    expect(screen.queryByText("Bad words")).toBeNull();
    expect(within(lineOf("Stop it")).getByText("Hidden, because you have blocked this person")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Reactions" })).toBeNull();
    expect(api.plans.blocked).toEqual([{ id: imran.id, name: "Imran" }]);

    cleanup();
    await openApp("/settings");
    fireEvent.click(await screen.findByRole("link", { name: "See the blocked people" }));
    fireEvent.click(await screen.findByRole("button", { name: "Unblock Imran" }));
    expect(await screen.findByText(/^You have not blocked anybody/)).toBeTruthy();
    expect(api.plans.blocked).toEqual([]);
  });

  it("shows no message before the page knows who is blocked", async () => {
    const { api, id, say } = start();
    say(imran, "Bad words");
    api.plans.blocked = [{ id: imran.id, name: "Imran" }];
    api.routes["GET /chats"] = refused(503, "unavailable", "Please try again.");
    await openChat(id);
    expect(await screen.findByText("The messages could not be loaded", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText("Bad words")).toBeNull();
    delete api.routes["GET /chats"];
    press("Try again");
    expect(await screen.findByText("No messages yet. Say hello.")).toBeTruthy();
  });

  it("sends a report only after a yes, and a demo shows the email", async () => {
    const { api, id, say } = start();
    const { id: messageId } = say(rafi, "Bad words");
    say(me, "My own");
    await openChat(id);
    expect((await openActions("My own")).queryByRole("button", { name: /Report|Block/ })).toBeNull();
    fireEvent.click((await openActions("Bad words")).getByRole("button", { name: "Report" }));
    expect(screen.getByText(/^An email with a copy of this message, .* Rafi and the group are not told\.$/)).toBeTruthy();
    expect(sentTo(api, /report/)).toHaveLength(0);
    press("Report the message");
    expect(await screen.findByText("Thank you. The email was sent.")).toBeTruthy();
    expect(sentTo(api, /report/).map(({ route }) => route)).toEqual([`POST /groups/${id}/messages/${messageId}/report`]);
    press("Close");

    api.plans.reported = { isSent: false, email: { when: "You report a message", subject: "A message in Life Pulse was reported", title: "A message was reported", lines: ["Text: Bad words"], code: null, note: "" } };
    fireEvent.click((await openActions("Bad words")).getByRole("button", { name: "Report" }));
    press("Report the message");
    expect(await screen.findByText("Text: Bad words")).toBeTruthy();
    expect(screen.getByText(/^No email was sent/)).toBeTruthy();
  });
});

describe("the ready-made answers of a sample group", () => {
  it("come some seconds after a message, and not when a guest is there", async () => {
    const { api, id, plans } = start();
    plans.groups = [aGroup({ others: [imran], isSample: true })];
    const sample = plans.groups[0]!.group;
    const [withGuest] = [aGroup({ others: [imran, aMember("Sumi", { kind: "guest" })], isSample: true })];
    plans.groups.push(withGuest);
    expect(id).not.toBe(sample.id);
    await openChat(sample.id);
    expect(await screen.findByText("Sample members send ready-made replies.")).toBeTruthy();
    write("Who is in?");
    expect(await screen.findByText("Sounds good to me.", {}, { timeout: 4000 })).toBeTruthy();
    expect(sentTo(api, /sample-answer/)).toHaveLength(1);

    cleanup();
    await openChat(withGuest.group.id);
    await screen.findByText(/Say hello/);
    write("Only you and me");
    await screen.findByText("Only you and me");
    await new Promise((resolve) => setTimeout(resolve, 2700));
    expect(sentTo(api, /sample-answer/)).toHaveLength(1);
  });
});
