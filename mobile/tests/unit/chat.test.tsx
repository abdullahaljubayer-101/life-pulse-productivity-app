import { photoLinkSchema, type LiveListener, type Message } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { launchImageLibraryAsync } from "expo-image-picker";
import { router } from "expo-router";
import { AppState, DeviceEventEmitter, Platform, StyleSheet, type ViewStyle } from "react-native";
import { aGroup, aMember, aMessage, aProject, aTodo, myId } from "../../../shared/tests/fake-plans.ts";
import { phone } from "../../src/features/offline/phone.ts";
import { network } from "./native-parts.ts";
import { allSent, fakeApi, ok, openApp, refused, tisha } from "./open-app.ts";

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual<object>("react-native-safe-area-context"),
  // A phone with a bar at the bottom of its screen.
  useSafeAreaInsets: () => ({ top: 50, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: { manipulate: () => ({ resize: jest.fn(), renderAsync: () => Promise.resolve({ saveAsync: () => Promise.resolve({ uri: "file:///small.jpg" }) }) }) },
}));
const mockLive = { listener: null as LiveListener | null, isClosed: false };
jest.mock("../../src/features/chat/open-live.ts", () => ({
  openLive: (_live: object, listener: LiveListener) => {
    Object.assign(mockLive, { listener, isClosed: false });
    queueMicrotask(listener.onOpen);
    return { renew: jest.fn(), close: () => (mockLive.isClosed = true) };
  },
}));

const [rafi, imran] = [aMember("Rafi"), aMember("Imran", { kind: "sample" })];
const me = aMember("Tisha", { id: myId });
function start({ isOwner = true } = {}) {
  const api = fakeApi(tisha);
  const page = aGroup({ isOwner, others: [rafi, imran] });
  api.plans.groups = [page];
  const { id } = page.group;
  return { api, plans: api.plans, id, say: (author: typeof rafi, text: string, fields?: Partial<Message>) => api.plans.say(id, author, text, fields) };
}
type Api = ReturnType<typeof fakeApi>;
const sentTo = (api: Api, route: RegExp) => api.sent.filter((one) => route.test(one.route));
const press = async (name: string | RegExp) => fireEvent.press((await screen.findAllByRole("button", { name })).at(-1)!);
const openChat = async (id: string) => {
  await openApp(`/groups/${id}/chat`);
  await screen.findByRole("link", { name: /People and projects$/ });
};
const write = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText("Message"), text);
  await press("Send");
};
const openActions = async (text: string) => {
  await press(new RegExp(`^More for the message .*: ${text}`));
  return within(await screen.findByTestId("message-actions"));
};
const offline: Api["routes"][string] = () => Promise.reject(new TypeError("Network request failed"));
/** Nothing gets through, and the phone knows it. */
function goOffline(api: Api) {
  const { routes } = api;
  api.routes = new Proxy(routes, { get: () => offline });
  network.change(false);
  return async () => {
    api.routes = routes;
    await act(() => Promise.resolve(network.change(true)));
  };
}

describe(`the chat on ${Platform.OS}`, () => {
  it("opens from the list, which shows the last message and how many are new", async () => {
    const { id, say } = start();
    say(rafi, "", { kind: "notice", notice: { kind: "joined", person: null } });
    say(rafi, "I found a bus");
    await openApp("/home");
    expect(await screen.findByRole("link", { name: "Weekend Team, 1 new message, Rafi: I found a bus" })).toBeTruthy();
    await fireEvent.press(await screen.findByRole("tab", { name: "Groups, 1 new message" }));
    await fireEvent.press(await screen.findByRole("link", { name: "Weekend Team, 3 members, 1 new message, Rafi: I found a bus" }));
    expect(await screen.findByText("Rafi has joined")).toBeTruthy();
    expect(screen.getByText("Today")).toBeTruthy();
    expect(screen).toHavePathname(`/groups/${id}/chat`);
    await press("Back");
    expect(await screen.findByRole("link", { name: "Weekend Team, 3 members, Rafi: I found a bus" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Groups" })).toBeTruthy();
  });

  it("sends a message, and shows what the server does not take", async () => {
    const { api, id } = start();
    await openChat(id);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await write("  Hello  ");
    await waitFor(() => expect(api.plans.messages.map(({ text }) => text)).toEqual(["Hello"]));
    expect(screen.getByLabelText("Message").props.value).toBe("");
    api.routes[`POST /groups/${id}/messages`] = refused(429, "too_many_requests", "You have sent many messages today.");
    await write("One more");
    expect(await screen.findByText("You have sent many messages today.")).toBeTruthy();
    await press("Remove");
    await waitFor(() => expect(screen.queryByText("One more")).toBeNull());
  });

  it("can be read and written without internet, also after the app was closed", async () => {
    const { api, id, say } = start();
    say(rafi, "Who comes?");
    await openChat(id);
    await screen.findByText("Who comes?");
    await allSent();
    const goOnline = goOffline(api);
    await screen.unmount();
    await openChat(id);
    expect(await screen.findByText("Who comes?")).toBeTruthy();
    await write("I do");
    expect(await screen.findByText("Waits for the internet")).toBeTruthy();
    // A reaction does not wait, and says why.
    const actions = await openActions("Who comes");
    await fireEvent.press(actions.getByRole("button", { name: "React with 👍" }));
    expect(await actions.findByText(/^The server cannot be reached/)).toBeTruthy();
    await screen.unmount();
    await openApp("/home");
    expect(await screen.findByText("No internet. 1 change waits.")).toBeTruthy();
    await goOnline();
    await waitFor(() => expect(api.plans.messages.map(({ text }) => text)).toEqual(["Who comes?", "I do"]), { timeout: 10_000 });
    // The first try was without internet. It is the same message, so the API would know it.
    expect(new Set(sentTo(api, /^POST .*messages$/).map(({ body }) => (body as { id: string }).id)).size).toBe(1);
  });

  it("answers, reacts, changes and deletes", async () => {
    const { api, id, say } = start({ isOwner: false });
    const first = say(rafi, "Who comes?");
    say(me, "I come");
    await openChat(id);
    await screen.findByText("I come");
    let actions = await openActions("Who comes");
    for (const name of ["Change", "Delete"]) expect(actions.queryByRole("button", { name })).toBeNull();
    await fireEvent.press(actions.getByRole("button", { name: "React with 🎉" }));
    await press("🎉 You");
    await waitFor(() => expect(screen.queryByRole("button", { name: "🎉 You" })).toBeNull());

    actions = await openActions("Who comes");
    await fireEvent.press(actions.getByRole("button", { name: "Answer" }));
    expect(screen.getByText("Answer to Rafi")).toBeTruthy();
    await write("Me too");
    await waitFor(() => expect(sentTo(api, /^POST .*messages$/)[0]?.body).toMatchObject({ text: "Me too", replyToId: first.id }));

    actions = await openActions("I come");
    await fireEvent.press(actions.getByRole("button", { name: "Change" }));
    expect(screen.getByLabelText("Message").props.value).toBe("I come");
    await fireEvent.changeText(screen.getByLabelText("Message"), "I come later");
    await press("Save");
    expect(await screen.findByText("I come later")).toBeTruthy();

    actions = await openActions("I come later");
    await fireEvent.press(actions.getByRole("button", { name: "Delete" }));
    await press("Delete the message");
    expect(await screen.findByText("Deleted message")).toBeTruthy();
  });

  it("sends a photo with words, and shows one big", async () => {
    const { api, id, say } = start();
    say(rafi, "", { photo: { id: "1b4e28ba-2fa1-4d2e-8f00-000000000001", width: 800, height: 600 } });
    await openChat(id);
    await fireEvent.press(await screen.findByLabelText("Photo of Rafi"));
    await press("Close the photo");
    expect(sentTo(api, /^GET .*photos/)).toHaveLength(1);
    expect(photoLinkSchema.parse(api.plans.answer(sentTo(api, /^GET .*photos/)[0]!.route)).url).toMatch(/^https/);

    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///big.jpg", width: 4000, height: 3000 }] });
    await press("Send a photo");
    expect(await screen.findByLabelText("The photo that you have chosen")).toBeTruthy();
    api.routes[`POST /groups/${id}/photos`] = refused(429, "too_many_requests", "You have sent 30 photos today.");
    await write("The hotel");
    expect(await screen.findByText("You have sent 30 photos today.")).toBeTruthy();
    const mine = aMessage({ groupId: id, number: 2, change: 2, author: { id: myId, name: "Tisha", kind: "person" }, text: "The hotel", photo: { id: "1b4e28ba-2fa1-4d2e-8f00-000000000002", width: 4, height: 3 } });
    api.routes[`POST /groups/${id}/photos`] = ok(mine);
    await press("Send");
    expect(await screen.findByLabelText("Photo of you")).toBeTruthy();
    const ids = sentTo(api, /^POST .*photos$/).map(({ body }) => (body as FormData).get("id"));
    expect(ids[0]).toBe(ids[1]);
  });

  it("shows a to-do as a card, and ticks it off on the phone", async () => {
    const { api, plans, id } = start();
    const group = { id, name: "Weekend Team" };
    const project = aProject({ name: "Trip", group, sharedBy: { id: myId, name: "Tisha" } });
    plans.projects = [project];
    plans.todos = [aTodo({ title: "Book the seats", project, group, assignee: { id: rafi.id, name: "Rafi" } }), aTodo({ title: "Secret" })];
    await openChat(id);
    await allSent();
    await press("Send a to-do");
    expect(screen.queryByText("Secret")).toBeNull();
    await press("Book the seats, Trip");
    expect(await screen.findByText("To-do for Rafi")).toBeTruthy();
    const goOnline = goOffline(api);
    await press("Mark done");
    expect(await screen.findByText("Done")).toBeTruthy();
    await goOnline();
    await allSent();
    expect(plans.todos[0]!.completedAt).not.toBeNull();
  });

  it("is over for somebody who was removed, and nothing of it stays on the phone", async () => {
    const { api, id, say } = start({ isOwner: false });
    say(rafi, "Secret");
    await openChat(id);
    await screen.findByText("Secret");
    const gone = refused(404, "not_found", "This group does not exist.");
    for (const route of [`POST /groups/${id}/messages`, `GET /groups/${id}/messages?since=1`]) api.routes[route] = gone;
    await write("Still there?");
    expect(await screen.findByText("This chat is over for you")).toBeTruthy();
    expect(phone.open!.chats.getState()).toEqual({ chats: [], blocked: [], unsentCount: 0 });
  });

  it("needs no room for the bar of the system while the keyboard is open", async () => {
    const { id } = start();
    await openChat(id);
    const space = () => StyleSheet.flatten((screen.getByTestId("writing").props as { style: ViewStyle }).style)?.paddingBottom;
    const say = (event: string) => act(() => void DeviceEventEmitter.emit(event, { endCoordinates: { height: 300, screenY: 500, screenX: 0, width: 400 } }));
    expect(space()).toBe(34);
    await say(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow");
    expect(space()).toBe(12);
    await say(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide");
    expect(space()).toBe(34);
  });

  it("is live while it is on the screen, and not behind another app", async () => {
    const { api, id, say } = start();
    say(rafi, "Hello");
    api.routes[`POST /groups/${id}/seen`] = () => ok({ online: [rafi.id], reads: [], change: api.plans.messages.length, isLive: true, room: { messages: "little", photos: "enough" } })();
    api.routes[`POST /groups/${id}/channel`] = ok({
      live: { url: "https://project.supabase.co", key: "k", channel: "life-pulse:x", token: "t", expiresAt: new Date(Date.now() + 600_000).toISOString() },
    });
    const listeners = jest.spyOn(AppState, "addEventListener");
    await openChat(id);
    await waitFor(() => expect(screen.getByText("3 members, 2 online")).toBeTruthy());
    expect(screen.getByText(/^Our free database is nearly full/)).toBeTruthy();
    const hear = (event: string, data: object) => act(() => Promise.resolve(mockLive.listener!.onEvent(event, data)));
    await hear("typing", { personId: rafi.id });
    expect(screen.getByText("Rafi is typing")).toBeTruthy();
    await hear("message", { message: say(rafi, "Are you there?"), last: 2 });
    expect(await screen.findByText("Are you there?")).toBeTruthy();
    const tell = (state: string) => act(() => Promise.resolve(listeners.mock.calls.forEach(([, listener]) => (listener as (state: string) => void)(state))));
    await tell("background");
    expect(mockLive.isClosed).toBe(true);
    // What was read goes out at most every two seconds, and at the latest here.
    await waitFor(() => expect(sentTo(api, /read$/).map(({ body }) => body)).toEqual([{ number: 1 }, { number: 2 }]));
    await tell("active");
    await waitFor(() => expect(mockLive.isClosed).toBe(false));
    await waitFor(() => expect(screen.getByText("3 members, 2 online")).toBeTruthy());
    goOffline(api);
    await write("Later");
    // Without internet, nobody knows who is there.
    expect(await screen.findByText("Waits for the internet")).toBeTruthy();
    expect(screen.getByText("3 members")).toBeTruthy();
  });
});

describe(`blocking and reporting on ${Platform.OS}`, () => {
  it("hides everything of a person without internet too, until it is taken back in the settings", async () => {
    const { api, id, say } = start();
    const first = say(imran, "Bad words");
    say(rafi, "Stop it", { replyTo: { id: first.id, author: first.author, text: first.text, hasPhoto: false, isDeleted: false }, reactions: [{ emoji: "👍", people: [imran.id] }] });
    await openChat(id);
    await openActions("Bad words");
    const goOnline = goOffline(api);
    await press("Block Imran");
    expect(screen.getByText(/^You do not see messages, photos and reactions of Imran any more/)).toBeTruthy();
    await press("Block Imran");
    expect(await screen.findByText("You have blocked Imran. You can take it back in the settings.")).toBeTruthy();
    expect(screen.queryByText("Bad words")).toBeNull();
    expect(screen.getByText("Hidden, because you have blocked this person")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^👍/ })).toBeNull();
    expect(api.plans.blocked).toEqual([]);
    await goOnline();
    await waitFor(() => expect(api.plans.blocked).toEqual([{ id: imran.id, name: "Imran" }]));

    await act(() => Promise.resolve(router.push("/settings/blocked")));
    await press("Unblock Imran");
    expect(await screen.findByText(/^You have not blocked anybody/)).toBeTruthy();
    await waitFor(() => expect(api.plans.blocked).toEqual([]));
  });

  it("sends a report only after a yes, and a demo shows the email", async () => {
    const { api, id, say } = start();
    const { id: messageId } = say(rafi, "Bad words");
    say(me, "My own");
    await openChat(id);
    expect((await openActions("My own")).queryByRole("button", { name: /Report|Block/ })).toBeNull();
    await openActions("Bad words");
    await press("Report");
    expect(screen.getByText(/^An email with a copy of this message, .* Rafi and the group are not told\.$/)).toBeTruthy();
    expect(sentTo(api, /report/)).toHaveLength(0);
    await press("Report the message");
    expect(await screen.findByText("Thank you. The email was sent.")).toBeTruthy();
    expect(sentTo(api, /report/).map(({ route }) => route)).toEqual([`POST /groups/${id}/messages/${messageId}/report`]);
    await press("Close");

    api.plans.reported = { isSent: false, email: { when: "You report a message", subject: "A message in Life Pulse was reported", title: "A message was reported", lines: ["Text: Bad words"], code: null, note: "" } };
    await openActions("Bad words");
    await press("Report");
    await press("Report the message");
    expect(await screen.findByText("Text: Bad words")).toBeTruthy();
    expect(screen.getByText(/^No email was sent/)).toBeTruthy();
  });
});

describe(`the ready-made answers of a sample group on ${Platform.OS}`, () => {
  it("come some seconds after a message", async () => {
    const { api, plans } = start();
    plans.groups = [aGroup({ others: [imran], isSample: true })];
    await openChat(plans.groups[0]!.group.id);
    expect(await screen.findByText("Sample members send ready-made replies.")).toBeTruthy();
    await write("Who is in?");
    expect(await screen.findByText("Sounds good to me.", {}, { timeout: 4000 })).toBeTruthy();
    expect(sentTo(api, /sample-answer/)).toHaveLength(1);
  });
});
