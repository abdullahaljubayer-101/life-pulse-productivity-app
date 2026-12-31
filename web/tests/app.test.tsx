import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { heading, press } from "./helpers.ts";
import { fakeApi, nadia, never, ok, openApp, refused, tisha } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the start", () => {
  it("shows at once that the server is being asked, and never an empty page", () => {
    fakeApi(tisha).routes["GET /session"] = never;
    openApp("/home");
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
    openApp("/home");
    expect(await screen.findByText(message)).toBeTruthy();

    api.routes["GET /session"] = works;
    press("Try again");
    await heading(/, Tisha$/);
  });
});

describe("the pages", () => {
  it.each([
    ["/", "Life Pulse"],
    ["/signup", "Sign up"],
    ["/login", "Log in"],
    ["/forgot", "New password"],
    ["/some/other/page", "Not found"],
  ])("%s has one clear heading for everybody: %s", (path, title) => {
    fakeApi(null);
    openApp(path);
    expect(screen.getAllByRole("heading", { level: 1 }).map((one) => one.textContent)).toEqual([title]);
  });

  it.each([
    ["/todos", "To-dos"],
    ["/calendar", "Calendar"],
    ["/projects", "Projects"],
    ["/habits", "Habits"],
    ["/groups", "Groups"],
    ["/money", "Money"],
    ["/add", "Add"],
    ["/design", "Building blocks"],
    ["/settings", "Settings"],
    ["/settings/password", "Change password"],
    ["/settings/delete", "Delete account"],
    ["/settings/emails", "Emails"],
  ])("%s has one clear heading after the log-in: %s", async (path, title) => {
    fakeApi(tisha).routes["GET /demo/emails"] = ok({ emails: [] });
    openApp(path);
    await heading(title);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("say so when a part is not built yet", async () => {
    fakeApi(tisha);
    openApp("/money");
    expect(await screen.findByRole("heading", { name: "Not built yet" })).toBeTruthy();
  });

  it("move the focus when somebody goes to another one, so a screen reader reads it", async () => {
    fakeApi(tisha);
    openApp("/home");
    await heading(/Tisha/);
    fireEvent.click(within(screen.getAllByRole("navigation", { name: "Main" })[0]!).getByRole("link", { name: "Money" }));
    await heading("Money");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });
});

const publicPages = ["/", "/forgot", "/login", "/signup"];
const privatePages = ["/add", "/calendar", "/design", "/groups", "/habits", "/home", "/money", "/projects", "/settings", "/todos"];

it.each([
  ["a visitor", null, publicPages],
  ["a visitor of the demo", nadia, [...privatePages, "/settings/emails", ...publicPages]],
  ["a person", tisha, [...privatePages, "/settings/delete", "/settings/password", "/"]],
])("every link that %s sees leads to a page that exists", async (_name, profile, pages) => {
  fakeApi(profile).routes["GET /demo/emails"] = ok({ emails: [] });
  const [open, seen] = [["/", ...(profile ? ["/home"] : [])], new Set<string>()];
  while (open.length > 0) {
    const path = open.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    openApp(path);
    if (!publicPages.includes(path)) await screen.findAllByRole("navigation", { name: "Main" });
    if (profile && path === "/") await screen.findByRole("link", { name: "Open Life Pulse" });
    expect(screen.queryByText("This page does not exist")).toBeNull();
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href")!);
    open.push(...links.filter((link) => link.startsWith("/")));
  }
  expect([...seen].sort()).toEqual([...pages].sort());
});
