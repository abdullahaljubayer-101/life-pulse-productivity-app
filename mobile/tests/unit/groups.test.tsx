import type { Project } from "@life-pulse/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking, Platform, Share } from "react-native";
import { aGroup, aMember, aProject, aTodo, myId } from "../../../shared/tests/fake-plans.ts";
import { allSent, fakeApi, ok, openApp, refused, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const [rafi, imran] = [aMember("Rafi"), aMember("Imran", { kind: "sample" })];
const team = () => aGroup({ others: [rafi, imran] });
const shared = (fields: Partial<Project> = {}) => aProject({ name: "Trip", group: { id: "", name: "Weekend Team" }, sharedBy: { id: rafi.id, name: "Rafi" }, canDelete: false, ...fields });
function start({ groups = [team()], projects = [] as Project[] } = {}) {
  const api = fakeApi(tisha);
  api.plans.groups = groups;
  const group = groups[0] && { id: groups[0].group.id, name: groups[0].group.name };
  api.plans.projects = projects.map((one) => (one.group && group ? { ...one, group } : one));
  return { api, plans: api.plans, id: group?.id ?? "" };
}
/** What was sent besides the plans and what an open chat asks. */
const routes = ({ sent }: ReturnType<typeof fakeApi>) => sent.map(({ route }) => route).filter((route) => !route.startsWith("GET") && route !== "POST /sync" && !/\/(seen|channel|read)$/.test(route));
const heading = (name: string) => screen.findByRole("header", { name });
const press = async (name: string | RegExp) => fireEvent.press((await screen.findAllByRole("button", { name })).at(-1)!);
const follow = async (name: string | RegExp) => fireEvent.press(await screen.findByRole("link", { name }));
/** The list leads to the chat, and the top of the chat to the people and the projects. */
const openGroup = async () => {
  await follow(/^Weekend Team, \d members/);
  await follow(/^Weekend Team, .*People and projects$/);
  await heading("Weekend Team");
};
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const pick = async (field: string, choice: string) => {
  await press(new RegExp(`^${field}, `));
  await fireEvent.press(screen.getByRole("radio", { name: choice }));
};
const withoutInternet = (api: ReturnType<typeof fakeApi>) => {
  api.routes["POST /sync"] = () => Promise.reject(new TypeError("Network request failed"));
};

describe(`groups on ${Platform.OS}`, () => {
  it("are made with a name, and then they have a link to share", async () => {
    const { api } = start({ groups: [] });
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await openApp("/add");
    await follow("Group");
    await heading("New group");
    await press("Back");
    expect(await screen.findByText("No groups yet")).toBeTruthy();
    await follow("Make a group");
    await heading("New group");
    await press("Make the group");
    expect(await screen.findByText("Please write a name.")).toBeTruthy();
    await type("Name", "Cox's Bazar trip");
    await press("Make the group");
    await heading("Cox's Bazar trip");
    expect(screen).toHavePathname(`/groups/${api.plans.groups[0]!.group.id}`);
    await press("Make a link");
    await press("Share the link");
    expect(share).toHaveBeenCalledWith({ message: "https://life-pulse-web.vercel.app/join/ABCDE-23456" });
    await press("End the link");
    await press("End the link");
    expect(await screen.findByRole("button", { name: "Make a link" })).toBeTruthy();
  });

  it("show who is in them, and the owner can remove somebody and allow them again", async () => {
    const { api, id } = start();
    await openApp("/groups");
    await openGroup();
    expect([screen.getByText("You, owner"), screen.getByText("Sample")]).toHaveLength(2);
    await press("Remove Rafi");
    expect(screen.getByText(/Rafi sees nothing of the group any more/)).toBeTruthy();
    expect(routes(api)).toEqual([]);
    await press("Remove Rafi");
    await press("Allow Rafi again");
    await waitFor(() => expect(routes(api)).toEqual([`DELETE /groups/${id}/members/${rafi.id}`, `DELETE /groups/${id}/removed/${rafi.id}`]));
  });

  it("can be read without internet, and say why nothing in them can be changed", async () => {
    const { api, id } = start({ projects: [shared()] });
    await openApp("/groups");
    await screen.findByText("Weekend Team");
    await allSent();
    withoutInternet(api);
    api.routes[`GET /groups/${id}`] = () => Promise.reject(new TypeError("Network request failed"));
    await openGroup();
    expect([screen.getByText("Rafi"), screen.getByText("Trip")]).toHaveLength(2);
    await press("Leave the group");
    await press("Leave the group");
    expect(await screen.findAllByText("The server cannot be reached. Please check your internet and try again.")).not.toHaveLength(0);
    expect(routes(api)).toEqual([]);
  });

  it("let an owner choose the next one before leaving, and say what stays", async () => {
    const { api, id } = start({ projects: [shared({ sharedBy: { id: myId, name: "Tisha" } })] });
    await openApp(`/groups/${id}`);
    await press("Leave the group");
    expect(screen.getByText(/1 project that you have shared stays with the group/)).toBeTruthy();
    await press(/^Who is the owner after you\?, /);
    // A sample person cannot be the owner.
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    await press("Leave the group");
    await waitFor(() => expect(screen).toHavePathname("/groups"));
    expect(api.sent.find(({ route }) => route === `POST /groups/${id}/leave`)).toMatchObject({ body: { newOwnerId: rafi.id } });
    expect(await screen.findByText("No groups yet")).toBeTruthy();
  });

  it("show the group of a code first, and join it with the next tap", async () => {
    const { api } = start({ groups: [] });
    api.routes["GET /invites/ABCDE23456"] = ok({ name: "Weekend Team", memberCount: 3, isDemo: false });
    const page = team();
    const join = ok(page);
    api.routes["POST /invites/join"] = () => {
      api.plans.groups = [page];
      return join();
    };
    await openApp("/groups");
    await follow("Join with a code");
    await heading("Join a group");
    await type("Code or link", "hello");
    await press("Go on");
    expect(await screen.findByText("A code has 10 letters and numbers, like ABCDE-23456.")).toBeTruthy();
    await type("Code or link", "https://life-pulse-web.vercel.app/join/ABCDE-23456");
    await press("Go on");
    expect(await screen.findByText(/3 people are in it/)).toBeTruthy();
    expect(routes(api)).toEqual([]);
    await press("Join as Tisha");
    await waitFor(() => expect(screen).toHavePathname(`/groups/${page.group.id}/chat`));
    expect(await screen.findByRole("link", { name: /^Weekend Team, .*People and projects$/ })).toBeTruthy();
  });

  it("send somebody with the code of a demo to the browser, because a phone has room for one person", async () => {
    const { api } = start({ groups: [] });
    api.routes["GET /invites/ABCDE23456"] = ok({ name: "Picnic", memberCount: 1, isDemo: true });
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    await openApp("/groups/join");
    await heading("Join a group");
    await type("Code or link", "ABCDE-23456");
    await press("Go on");
    expect(await screen.findByText("This group belongs to a demo. Please open its link in a browser.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Join as/ })).toBeNull();
    await press("Open in the browser");
    expect(openURL).toHaveBeenCalledWith("https://life-pulse-web.vercel.app/join/ABCDE-23456");
  });

  it("say when a code does not work", async () => {
    const { api } = start({ groups: [] });
    api.routes["GET /invites/ABCDE23456"] = refused(404, "not_found", "This link does not work any more. Please ask for a new one.");
    await openApp("/groups/join");
    await heading("Join a group");
    await type("Code or link", "abcde 23456");
    await press("Go on");
    expect(await screen.findByText("This link does not work any more. Please ask for a new one.")).toBeTruthy();
  });
});

describe(`a shared project on ${Platform.OS}`, () => {
  it("is shared after the page has said what that means, and what was changed on the phone is sent first", async () => {
    const { api } = start({ projects: [aProject({ name: "Trip" })] });
    await openApp(`/projects/${api.plans.projects[0]!.id}`);
    expect(await screen.findByText("Only you can see this project.")).toBeTruthy();
    await press("Share with a group");
    expect(screen.getByText(/It stays with the group, also when you leave/)).toBeTruthy();
    await pick("Group", "Weekend Team");
    await press("Finish the project");
    await press("Share the project");
    expect(await screen.findByText("Everybody in Weekend Team can see this project. You have shared it.")).toBeTruthy();
    const order = api.sent.map(({ route, body }) => (route === "POST /sync" ? (body as { changes: unknown[] }).changes.length : route));
    expect(order.indexOf(1)).toBeLessThan(order.findIndex((one) => String(one).startsWith("PUT")));
    await press("Stop sharing");
    expect(screen.getByText(/It goes back to you with all its to-dos/)).toBeTruthy();
    await press("Stop sharing");
    expect(await screen.findByText("Only you can see this project.")).toBeTruthy();
  });

  it("of somebody else can only be given back by the owner, and not deleted", async () => {
    const { api, id } = start({ projects: [shared({ canStopSharing: true })] });
    await openApp(`/projects/${api.plans.projects[0]!.id}/edit`);
    expect(await screen.findByText("Only Rafi can delete this project, because Rafi has shared it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete the project" })).toBeNull();
    await screen.unmount();
    await openApp(`/groups/${id}`);
    await follow(/^Trip, /);
    await press("Stop sharing");
    expect(screen.getByText(/It goes back to Rafi with all its to-dos/)).toBeTruthy();
    await press("Stop sharing");
    await waitFor(() => expect(screen).toHavePathname(`/groups/${id}`));
    expect(await screen.findByText(/No shared projects yet/)).toBeTruthy();
  });

  it("has to-dos that are given to somebody, also without internet, and no categories", async () => {
    const { api, plans, id } = start({ projects: [shared(), aProject({ name: "Garden" })] });
    await openApp(`/groups/${id}`);
    await follow(/^Trip, /);
    await allSent();
    const sync = api.routes["POST /sync"]!;
    withoutInternet(api);
    await follow("Add a to-do");
    await screen.findByLabelText("What do you want to do?");
    await type("What do you want to do?", "Buy a tent");
    expect(screen.queryByRole("button", { name: /^Category, / })).toBeNull();
    await pick("Who does it\\?", "Rafi");
    // Another project has other people.
    await pick("Project", "Garden");
    expect(screen.queryByRole("button", { name: /^Who does it\?, / })).toBeNull();
    await pick("Project", "Trip (Weekend Team)");
    await pick("Who does it\\?", "Rafi");
    await press("Add the to-do");
    expect(await screen.findByText("For Rafi")).toBeTruthy();
    api.routes["POST /sync"] = sync;
    await allSent();
    expect(plans.todos[0]).toMatchObject({ title: "Buy a tent", assignee: { name: "Rafi" }, group: { id } });
  });

  it("keeps its to-dos: one can only go to another project of the group, and not everybody deletes it", async () => {
    const { plans } = start({ groups: [aGroup({ isOwner: false, others: [aMember("Rafi", { id: rafi.id, isOwner: true })] })], projects: [shared(), aProject({ name: "Garden" })] });
    const [trip] = plans.projects;
    plans.todos = [aTodo({ title: "Tent", project: { id: trip!.id, name: "Trip" }, group: trip!.group, canDelete: false, completedBy: { id: myId, name: "Tisha" } })];
    await openApp(`/todos/${plans.todos[0]!.id}`);
    await press(/^Project, /);
    expect(screen.getByRole("radio", { name: "Trip" })).toBeTruthy();
    expect([screen.queryByRole("radio", { name: /Garden/ }), screen.queryByRole("radio", { name: "No project" })]).toEqual([null, null]);
    expect(screen.getByText("Only who has added this to-do and the owner of the group can delete it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete the to-do" })).toBeNull();
  });
});
