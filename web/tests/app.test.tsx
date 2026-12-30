import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openApp } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const healthy = () => Promise.resolve(Response.json({ status: "ok", database: "postgres", uptimeSeconds: 1 }));
const refused = (code: string, message: string) => () =>
  Promise.resolve(Response.json({ error: { code, message, fields: {}, requestId: "1" } }, { status: 503 }));

describe("the server on Home", () => {
  it("shows at once that it is being asked, and never an empty place", () => {
    openApp("/home");
    expect(screen.getByRole("status").textContent).toBe("Waking up the server. This can take a few seconds.");
  });

  it("is ready when the API answers", async () => {
    openApp("/home", healthy);
    expect(await screen.findByText("The server is ready.")).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls.map(([address]) => address)).toEqual(["/api/health"]);
  });

  it.each([
    ["without internet", () => Promise.reject(new TypeError("Failed to fetch")), /cannot be reached/],
    ["when the database is not ready", refused("unavailable", "The database is not ready."), /database is not ready/],
    ["when the server before the API fails", () => Promise.resolve(new Response("A server error", { status: 500 })), /has a problem/],
  ])("explains it %s, and can be asked again", async (_name, answer, message) => {
    openApp("/home", answer);
    expect((await screen.findByRole("alert")).textContent).toMatch(message);

    vi.mocked(fetch).mockImplementation(healthy);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The server is ready.")).toBeTruthy();
  });
});

describe("the pages", () => {
  it.each([
    ["/", "Life Pulse"],
    ["/todos", "To-dos"],
    ["/calendar", "Calendar"],
    ["/projects", "Projects"],
    ["/habits", "Habits"],
    ["/groups", "Groups"],
    ["/money", "Money"],
    ["/add", "Add"],
    ["/design", "Building blocks"],
    ["/some/other/page", "Not found"],
  ])("%s has one clear heading: %s", (path, heading) => {
    openApp(path);
    expect(screen.getAllByRole("heading", { level: 1 }).map((one) => one.textContent)).toEqual([heading]);
  });

  it("say so when a part is not built yet", () => {
    openApp("/money");
    expect(screen.getByRole("heading", { name: "Not built yet" })).toBeTruthy();
  });

  it("move the focus when somebody goes to another one, so a screen reader reads it", async () => {
    openApp("/home");
    fireEvent.click(within(screen.getAllByRole("navigation", { name: "Main" })[0]!).getByRole("link", { name: "Money" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Money" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });
});

it("every link leads to a page that exists", () => {
  const [open, seen] = [["/"], new Set<string>()];
  while (open.length > 0) {
    const path = open.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    openApp(path, healthy);
    expect(screen.queryByText("This page does not exist")).toBeNull();
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href")!);
    open.push(...links.filter((link) => link.startsWith("/")));
    cleanup();
  }
  expect([...seen].sort()).toEqual(["/", "/add", "/calendar", "/design", "/groups", "/habits", "/home", "/money", "/projects", "/todos"]);
});
