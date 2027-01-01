import type { GroupPage, Profile, Project } from "@life-pulse/shared";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aGroup, aMember, aProject, aTodo, myId } from "../../shared/tests/fake-plans.ts";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, ok, openApp, refused, signedIn, tisha } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const [rafi, imran] = [aMember("Rafi"), aMember("Imran", { kind: "sample" })];
const team = () => aGroup({ others: [rafi, imran] });
const shared = (fields: Partial<Project> = {}) => aProject({ name: "Trip", group: { id: "", name: "Weekend Team" }, sharedBy: { id: rafi.id, name: "Rafi" }, canDelete: false, ...fields });
function start({ groups = [team()], projects = [], profile = tisha }: { groups?: GroupPage[]; projects?: Project[]; profile?: Profile | null } = {}) {
  const api = fakeApi(profile);
  api.plans.groups = groups;
  const group = groups[0] && { id: groups[0].group.id, name: groups[0].group.name };
  api.plans.projects = projects.map((one) => (one.group && group ? { ...one, group } : one));
  return { api, plans: api.plans, id: group?.id ?? "" };
}
const routes = (api: ReturnType<typeof fakeApi>) => api.sent.map(({ route }) => route);

describe("groups", () => {
  it("are made with a name, and then they have a link to copy", async () => {
    const { api } = start({ groups: [] });
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }));
    const { pathNow } = await openApp("/groups");
    expect(await screen.findByText("No groups yet")).toBeTruthy();
    follow("Make a group");
    await heading("New group");
    press("Make the group");
    expect(errorOf("Name")).toBe("Please write a name.");
    type("Name", "Cox's Bazar trip");
    press("Make the group");
    await heading("Cox's Bazar trip");
    expect(pathNow()).toBe(`/groups/${api.plans.groups[0]!.group.id}`);
    fireEvent.click(await screen.findByRole("button", { name: "Make a link" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy the link" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/join/ABCDE-23456`);
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    press("End the link");
    fireEvent.click(within(screen.getByRole("group", { name: "End the link" })).getByRole("button", { name: "End the link" }));
    expect(await screen.findByRole("button", { name: "Make a link" })).toBeTruthy();
  });

  it("show who is in them, and the owner can remove somebody and allow them again", async () => {
    const { api, id } = start();
    await openApp(`/groups/${id}`);
    await heading("Weekend Team");
    expect([screen.getByText("You, owner"), screen.getByText("Sample"), screen.getByText("3 members")]).toHaveLength(3);
    press("Remove Rafi");
    expect(screen.getByText(/Rafi sees nothing of the group any more/)).toBeTruthy();
    expect(routes(api)).toEqual([]);
    fireEvent.click(within(screen.getByRole("group", { name: "Remove Rafi" })).getByRole("button", { name: "Remove Rafi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Allow Rafi again" }));
    await waitFor(() => expect(routes(api)).toEqual([`DELETE /groups/${id}/members/${rafi.id}`, `DELETE /groups/${id}/removed/${rafi.id}`]));
  });

  it("show a member only what a member can do", async () => {
    const { id } = start({ groups: [aGroup({ isOwner: false, others: [aMember("Rafi", { isOwner: true })] })] });
    await openApp(`/groups/${id}`);
    await heading("Weekend Team");
    for (const name of ["Remove Rafi", "Change the name", "Delete the group"]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave the group" })).toBeTruthy();
  });

  it("let an owner choose the next one before leaving, and say what stays", async () => {
    const { api, id } = start({ projects: [shared({ sharedBy: { id: myId, name: "Tisha" } })] });
    const { pathNow } = await openApp(`/groups/${id}`);
    await heading("Weekend Team");
    fireEvent.click(await screen.findByRole("button", { name: "Leave the group" }));
    const ask = within(screen.getByRole("group", { name: "Leave the group" }));
    expect(await ask.findByText(/1 project that you have shared stays with the group/)).toBeTruthy();
    // A sample person cannot be the owner.
    expect(ask.getAllByRole("option").map((one) => one.textContent)).toEqual(["Rafi"]);
    fireEvent.click(ask.getByRole("button", { name: "Leave the group" }));
    await waitFor(() => expect(pathNow()).toBe("/groups"));
    expect(api.sent[0]).toMatchObject({ route: `POST /groups/${id}/leave`, body: { newOwnerId: rafi.id } });
  });

  it("are deleted with the last real person, and say so before", async () => {
    const { id } = start({ groups: [aGroup({ others: [imran] })] });
    await openApp(`/groups/${id}`);
    fireEvent.click(await screen.findByRole("button", { name: "Leave and delete the group" }));
    expect(screen.getByText(/Nobody else here can be the owner, so the group is deleted/)).toBeTruthy();
  });

  it("can get another name", async () => {
    const { plans, id } = start();
    await openApp(`/groups/${id}`);
    fireEvent.click(await screen.findByRole("button", { name: "Change the name" }));
    type("Name of the group", "Football");
    press("Save");
    await heading("Football");
    expect(plans.groups[0]!.group.name).toBe("Football");
  });
});

describe("an invite link", () => {
  const invited = ok({ name: "Weekend Team", memberCount: 3, isDemo: false });

  it("shows the group first, and joins with one tap", async () => {
    const { api } = start({ groups: [] });
    api.routes["GET /invites/ABCDE-23456"] = invited;
    const page = team();
    api.routes["POST /invites/join"] = () => {
      api.plans.groups = [page];
      return Response.json(page);
    };
    const { pathNow } = await openApp("/join/ABCDE-23456");
    expect(await screen.findByText(/3 people are in it/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Join as Tisha" }));
    await waitFor(() => expect(pathNow()).toBe(`/groups/${page.group.id}/chat`));
    await heading("Weekend Team");
  });

  it("waits while somebody logs in first", async () => {
    const { api } = start({ groups: [], profile: null });
    api.routes["GET /invites/ABCDE-23456"] = invited;
    api.routes["POST /auth/sign-in"] = () => {
      api.profile = tisha;
      return signedIn()();
    };
    const { pathNow } = await openApp("/join/ABCDE-23456");
    fireEvent.click(await screen.findByRole("link", { name: "Log in" }));
    await heading("Log in");
    type("Email", "tisha@example.com");
    type("Password", "right password 1");
    press("Log in");
    await waitFor(() => expect(pathNow()).toBe("/join/ABCDE-23456"));
    expect(await screen.findByRole("button", { name: "Join as Tisha" })).toBeTruthy();
  });

  it("says when it does not work, and takes a code by hand", async () => {
    const { api } = start({ groups: [] });
    api.routes["GET /invites/ABCDE23456"] = refused(404, "not_found", "This link does not work any more. Please ask for a new one.");
    await openApp("/groups");
    fireEvent.click(await screen.findByRole("link", { name: "Join with a code" }));
    await heading("Join a group");
    type("Code or link", "hello");
    press("Go on");
    expect(errorOf("Code or link")).toBe("A code has 10 letters and numbers, like ABCDE-23456.");
    type("Code or link", "abcde 23456");
    press("Go on");
    expect(await screen.findByText("You cannot join with this link")).toBeTruthy();
  });
});

describe("a shared project", () => {
  it("is shared only after the page has said what that means", async () => {
    const { api, id } = start({ projects: [aProject({ name: "Trip" })] });
    await openApp(`/projects/${api.plans.projects[0]!.id}`);
    expect(await screen.findByText("Only you can see this project.")).toBeTruthy();
    press("Share with a group");
    expect(screen.getByText(/It stays with the group, also when you leave/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Share the project" }).disabled).toBe(true);
    fireEvent.change(await screen.findByLabelText("Group"), { target: { value: id } });
    press("Share the project");
    expect(await screen.findByText("Everybody in Weekend Team can see this project. You have shared it.")).toBeTruthy();
    press("Stop sharing");
    expect(screen.getByText(/It goes back to you with all its to-dos/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Stop sharing" })).getByRole("button", { name: "Stop sharing" }));
    expect(await screen.findByText("Only you can see this project.")).toBeTruthy();
  });

  it("of somebody else can only be given back by the owner, and not deleted", async () => {
    const { api, id } = start({ projects: [shared({ canStopSharing: true })] });
    const { pathNow } = await openApp(`/projects/${api.plans.projects[0]!.id}`);
    fireEvent.click(await screen.findByRole("button", { name: "Stop sharing" }));
    expect(screen.getByText(/It goes back to Rafi with all its to-dos/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Stop sharing" })).getByRole("button", { name: "Stop sharing" }));
    await waitFor(() => expect(pathNow()).toBe(`/groups/${id}`));
    cleanup();

    const again = start({ projects: [shared()] });
    await openApp(`/projects/${again.plans.projects[0]!.id}/edit`);
    expect(await screen.findByText("Only Rafi can delete this project, because Rafi has shared it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete the project" })).toBeNull();
  });

  it("has to-dos that are given to somebody, and no categories", async () => {
    const { api, plans, id } = start({ projects: [shared(), aProject({ name: "Garden" })] });
    await openApp(`/todos/new?project=${plans.projects[0]!.id}`);
    fireEvent.change(await screen.findByLabelText("What do you want to do?"), { target: { value: "Buy a tent" } });
    fireEvent.change(await screen.findByLabelText("Who does it?"), { target: { value: rafi.id } });
    expect(screen.queryByLabelText("Category")).toBeNull();
    // Another project has other people.
    fireEvent.change(screen.getByLabelText("Project"), { target: { value: plans.projects[1]!.id } });
    expect(screen.queryByLabelText("Who does it?")).toBeNull();
    fireEvent.change(screen.getByLabelText("Project"), { target: { value: plans.projects[0]!.id } });
    expect(screen.getByLabelText<HTMLSelectElement>("Who does it?").value).toBe("");
    fireEvent.change(screen.getByLabelText("Who does it?"), { target: { value: rafi.id } });
    press("Add the to-do");
    await heading("Trip");
    expect(api.sent[0]!.body).toMatchObject({ assigneeId: rafi.id, projectId: plans.projects[0]!.id });
    expect(await screen.findByText("For Rafi")).toBeTruthy();
    expect(plans.todos[0]!.group?.id).toBe(id);
  });

  it("keeps its to-dos: one can only go to another project of the group, and not everybody deletes it", async () => {
    const { api, plans } = start({ projects: [shared(), aProject({ name: "Garden" })] });
    const [trip] = plans.projects;
    plans.todos = [aTodo({ title: "Tent", project: { id: trip!.id, name: "Trip" }, group: trip!.group, canDelete: false, completedBy: { id: myId, name: "Tisha" } })];
    await openApp(`/todos/${plans.todos[0]!.id}`);
    await waitFor(() => expect(within(screen.getByLabelText("Project")).getAllByRole("option").map((one) => one.textContent)).toEqual(["Trip"]));
    expect(screen.getByText("Only who has added this to-do and the owner of the group can delete it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete the to-do" })).toBeNull();
    expect(api.sent).toEqual([]);
  });
});
