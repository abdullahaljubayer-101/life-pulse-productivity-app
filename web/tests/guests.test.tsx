import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aGroup, aMember, aProject, aTodo } from "../../shared/tests/fake-plans.ts";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, guest, nadia, ok, openApp, refused } from "./open-app.tsx";

const openGuestPage = vi.hoisted(() => vi.fn());
vi.mock("../src/features/groups/open-guest-page.ts", () => ({ openGuestPage }));
vi.mock("../src/features/chat/live.ts", () => ({ openLive: () => ({ renew: vi.fn(), close: vi.fn() }) }));

beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  openGuestPage.mockClear();
  window.history.replaceState(null, "", "/");
});

const owner = aMember("Nadia", { isOwner: true });
function start() {
  const api = fakeApi(guest);
  const page = aGroup({ isOwner: false, others: [owner] });
  api.plans.groups = [{ ...page, invite: null, canInvite: false }];
  const { id, name } = page.group;
  const project = aProject({ name: "Party", group: { id, name }, sharedBy: { id: owner.id, name: "Nadia" }, canDelete: false });
  api.plans.projects = [project];
  return { api, id, project };
}
const buttons = () => screen.queryAllByRole("button").map((one) => one.textContent);

describe("the link of a demo", () => {
  const preview = { name: "Weekend Team", memberCount: 1, isDemo: true };

  it("asks only for a name, and opens pages of their own for the guest", async () => {
    const api = fakeApi(nadia);
    api.routes["GET /invites/ABCDE-23456"] = ok(preview);
    api.routes["POST /demo/join"] = ok({ groupId: "4c1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e70" });
    await openApp("/join/ABCDE-23456");
    await heading("Join a group");
    expect(await screen.findByText(/Nadia stays logged in on the other pages/)).toBeTruthy();
    type("Your name", " ");
    press("Join as a guest");
    expect(errorOf("Your name")).toBe("Please enter your name.");
    type("Your name", "Sam");
    press("Join as a guest");
    await waitFor(() => expect(openGuestPage).toHaveBeenCalledWith("4c1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e70"));
    expect(api.sent).toMatchObject([{ body: { code: "ABCDE-23456", name: "Sam" }, headers: { "X-Session": "guest" } }]);
  });

  it("says so when nobody else can come in", async () => {
    const api = fakeApi(null);
    api.routes["GET /invites/ABCDE-23456"] = ok(preview);
    api.routes["POST /demo/join"] = refused(403, "not_allowed", "A demo has room for 5 guests, and they were all here already.");
    await openApp("/join/ABCDE-23456");
    fireEvent.click(await screen.findByRole("button", { name: "Join as a guest" }));
    expect(await screen.findByText("A demo has room for 5 guests, and they were all here already.")).toBeTruthy();
    expect(openGuestPage).not.toHaveBeenCalled();
  });
});

describe("the pages of a guest", () => {
  it("show one group and its chat, and nothing that only members can do", async () => {
    const { api, id } = start();
    const { pathNow } = await openApp(`/guest/groups/${id}/chat`);
    await heading("Weekend Team");
    expect(screen.getByText(/You are a guest in a demo, until/)).toBeTruthy();
    expect([screen.queryByRole("navigation"), screen.queryByRole("link", { name: "Groups" })]).toEqual([null, null]);
    type("Message", "Hello");
    press("Send");
    await waitFor(() => expect(api.sent.find(({ route }) => route === `POST /groups/${id}/messages`)?.headers).toMatchObject({ "X-Session": "guest" }));

    fireEvent.click(screen.getByRole("link", { name: /Weekend Team/ }));
    expect(await screen.findByText("Party")).toBeTruthy();
    expect(pathNow()).toBe(`/guest/groups/${id}`);
    expect(buttons()).toEqual(["Leave"]);
    expect(screen.queryByText("Invite people")).toBeNull();
  });

  it("let them add to-dos to a shared project and tick them, but not change the project", async () => {
    const { api, project } = start();
    api.plans.todos = [aTodo({ title: "Buy cake", project: { id: project.id, name: "Party" }, group: project.group })];
    await openApp(`/guest/projects/${project.id}`);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Buy cake" }));
    await waitFor(() => expect(api.sent.at(-1)?.route).toMatch(/^PUT \/todos\/.*\/done$/));
    expect([screen.queryByRole("link", { name: "Edit" }), ...buttons()]).toEqual([null, "Leave"]);
    follow("Add a to-do");
    await heading("New to-do");
    const projects = await screen.findByLabelText("Project");
    await waitFor(() => expect(within(projects).getAllByRole("option").map((one) => one.textContent)).toEqual(["Party"]));
    expect(screen.queryByLabelText("Category")).toBeNull();
  });

  it("cannot block, because there is no page to take it back", async () => {
    const { api, id } = start();
    api.plans.say(id, owner, "Who comes?");
    await openApp(`/guest/groups/${id}/chat`);
    fireEvent.click(await screen.findByRole("button", { name: /^More for/ }));
    expect([screen.queryByRole("button", { name: "Report" })?.textContent, screen.queryByRole("button", { name: /Block/ })]).toEqual(["Report", null]);
  });

  it("end with a goodbye when the guest leaves, and say so when the demo is over", async () => {
    const { api, id } = start();
    await openApp(`/guest/groups/${id}`);
    await heading("Weekend Team");
    press("Leave");
    expect(await screen.findByText(/You have left the group/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the start page" }).getAttribute("href")).toBe("/");
    expect(api.sent.map(({ route, headers }) => [route, headers["X-Session"]])).toEqual([["POST /auth/sign-out", "guest"]]);

    const over = start();
    await openApp(`/guest/groups/${over.id}/chat`);
    await heading("Weekend Team");
    for (const route of [`POST /groups/${over.id}/messages`, `GET /groups/${over.id}`]) over.api.routes[route] = refused(401, "not_signed_in", "Please log in first.");
    type("Message", "Are you there?");
    press("Send");
    expect(await screen.findByText(/This demo is over, or you have left it/)).toBeTruthy();
  });

  it("are not there for somebody without a visit, and for other addresses", async () => {
    fakeApi(null);
    await openApp("/guest/groups/4c1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e70/chat");
    expect(await screen.findByText(/This demo is over, or you have left it/)).toBeTruthy();
    fakeApi(guest);
    await openApp("/guest/money");
    expect(await screen.findByText("Your visit is over")).toBeTruthy();
  });
});
