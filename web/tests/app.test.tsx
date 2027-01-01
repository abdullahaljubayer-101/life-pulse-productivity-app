import { dayIn } from "@life-pulse/shared";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aGroup, aHabit, anEntry, aProject, aTodo } from "../../shared/tests/fake-plans.ts";
import { ErrorPage } from "../src/app/error-page.tsx";
import { pageFrom } from "../src/app/load-page.ts";
import { heading, press } from "./helpers.ts";
import { fakeApi, nadia, never, ok, openApp, refused, startApp, tisha } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("the start", () => {
  it("shows at once that the server is being asked, and never an empty page", () => {
    fakeApi(tisha).routes["GET /session"] = never;
    startApp("/home");
    expect(screen.getByRole("status").textContent).toBe("Waking up the server. This can take a few seconds.");
  });

  it.each([
    ["without internet", () => Promise.reject(new TypeError("Failed to fetch")), /cannot be reached/],
    ["when the database is not ready", refused(503, "unavailable", "The database is not ready."), /database is not ready/],
    ["when the server before the API fails", () => new Response("A server error", { status: 500 }), /has a problem/],
  ])("explains it %s, and can be tried again", async (_name, answer, message) => {
    const api = fakeApi(tisha);
    const works = api.routes["GET /session"]!;
    api.routes["GET /session"] = answer;
    await openApp("/home");
    expect(await screen.findByText(message)).toBeTruthy();

    api.routes["GET /session"] = works;
    press("Try again");
    await heading(/, Tisha$/);
  });
});

describe("the file of a page", () => {
  const openBroken = () => {
    const pages = [{ ErrorBoundary: ErrorPage, children: [{ path: "/", lazy: pageFrom(() => Promise.reject(new TypeError("Failed to fetch")), "Page") }] }];
    render(<RouterProvider router={createMemoryRouter(pages)} />);
  };

  it("that does not come without internet is explained, and the page is not loaded again by itself", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    openBroken();
    expect(await screen.findByRole("heading", { name: "This page could not be loaded" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Load the page again" })).toBeTruthy();
    expect(sessionStorage.length).toBe(0);
  });

  it("that never comes does not load the page again and again", async () => {
    sessionStorage.setItem("reloaded-at", String(Date.now()));
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json({}))));
    openBroken();
    expect(await screen.findByRole("heading", { name: "This page could not be loaded" })).toBeTruthy();
  });
});

describe("the pages", () => {
  it.each([
    ["/", "Life Pulse"],
    ["/signup", "Sign up"],
    ["/login", "Log in"],
    ["/forgot", "New password"],
    ["/some/other/page", "Not found"],
  ])("%s has one clear heading for everybody: %s", async (path, title) => {
    fakeApi(null);
    await openApp(path);
    await heading(title);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it.each([
    ["/todos", "To-dos"],
    ["/todos/new", "New to-do"],
    ["/calendar?day=2026-12-31", "December 2026"],
    ["/projects", "Projects"],
    ["/projects/new", "New project"],
    ["/search", "Search"],
    ["/habits", "Habits"],
    ["/habits/new", "New habit"],
    ["/money/new", "Spending or income"],
    ["/groups", "Groups"],
    ["/add", "Add"],
    ["/design", "Building blocks"],
    ["/settings", "Settings"],
    ["/settings/blocked", "Blocked people"],
    ["/settings/categories", "Categories"],
    ["/settings/password", "Change password"],
    ["/settings/delete", "Delete account"],
    ["/settings/emails", "Emails"],
  ])("%s has one clear heading after the log-in: %s", async (path, title) => {
    fakeApi(tisha).routes["GET /demo/emails"] = ok({ emails: [] });
    await openApp(path);
    await heading(title);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("move the focus when somebody goes to another one, so a screen reader reads it", async () => {
    fakeApi(tisha);
    await openApp("/home");
    await heading(/Tisha/);
    fireEvent.click(within(screen.getAllByRole("navigation", { name: "Main" })[0]!).getByRole("link", { name: "Groups" }));
    await heading("Groups");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });
});

const publicPages = ["/", "/forgot", "/login", "/signup"];
/** Without the menu, because somebody without an account can open it too. */
const pagesWithoutMenu = [...publicPages, "/join"];
const privatePages = [
  "/add", "/calendar", "/calendar?day=DAY", "/groups", "/groups/ID", "/groups/ID/chat", "/groups/new", "/habits", "/habits/ID", "/habits/new", "/home", "/join", "/money", "/money/ID", "/money/new",
  "/money?month=MONTH", "/projects", "/projects/ID", "/projects/ID/edit", "/projects/new", "/projects/new?group=ID", "/search",
  "/settings", "/settings/blocked", "/settings/categories", "/todos", "/todos/ID", "/todos/new", "/todos/new?day=DAY", "/todos/new?project=ID",
];
/** Without the parts that are different in each run. */
const withoutIds = (path: string) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, "ID").replace(/\d{4}-\d\d-\d\d/, "DAY").replace(/\d{4}-\d\d$/, "MONTH");

it.each([
  ["a visitor", null, publicPages],
  ["a visitor of the demo", nadia, [...privatePages, "/settings/emails", ...publicPages]],
  ["a person", tisha, [...privatePages, "/settings/delete", "/settings/password", "/"]],
])("every link that %s sees leads to a page that exists", async (_name, profile, pages) => {
  const { routes, plans } = fakeApi(profile);
  routes["GET /demo/emails"] = ok({ emails: [] });
  plans.groups.push(aGroup());
  plans.projects.push(aProject());
  plans.todos.push(aTodo({ dueDay: dayIn("Asia/Dhaka", new Date()), project: plans.projects[0] }));
  plans.habits.push(aHabit(), aHabit({ stoppedAt: "2026-12-30T12:00:00.000Z" }));
  plans.entries.push(anEntry({ day: dayIn("Asia/Dhaka", new Date()) }));
  const [open, seen] = [["/", ...(profile ? ["/home"] : [])], new Set<string>()];
  while (open.length > 0) {
    const path = open.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    await openApp(path);
    if (!pagesWithoutMenu.includes(path)) await screen.findAllByRole("navigation", { name: "Main" });
    if (profile && !publicPages.includes(path)) await waitFor(() => expect(screen.queryByText("Loading")).toBeNull());
    if (profile && path === "/") await screen.findByRole("link", { name: "Open Life Pulse" });
    expect(screen.queryByText("This page does not exist")).toBeNull();
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href")!);
    open.push(...links.filter((link) => link.startsWith("/")));
  }
  expect([...new Set([...seen].map(withoutIds))].sort()).toEqual([...pages].sort());
});
