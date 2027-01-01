import { dayIn, monthText } from "@life-pulse/shared";
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform, useColorScheme } from "react-native";
import { fakeApi, nadia, never, ok, openApp, refused, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const clockOnIphone = () => JSON.stringify(screen.toJSON()).match(/.*"statusBarStyle":"(\w+)"/)?.[1];

describe(`the app on ${Platform.OS}`, () => {
  it("shows at once that the server is being asked, and tells it who asks", async () => {
    const api = fakeApi(tisha);
    api.routes["GET /session"] = never;
    await openApp("/home");
    expect(screen.getByLabelText("Waking up the server. This can take a few seconds.")).toBeTruthy();
    expect(api.sent).toMatchObject([
      {
        address: "https://life-pulse-web.vercel.app/api/session",
        headers: { "X-App-Version": "0.1.0", Authorization: "Bearer token-of-this-session" },
      },
    ]);
  });

  it("shows the words of the API when this app is too old, and can try again", async () => {
    const api = fakeApi(tisha);
    const works = api.routes["GET /session"]!;
    const message = "This version of the app is too old. Please install the new one.";
    api.routes["GET /session"] = refused(426, "update_required", message);
    await openApp("/home");
    expect(await screen.findByText(message)).toBeTruthy();
    api.routes["GET /session"] = works;
    await fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByRole("header", { name: /, Tisha$/ })).toBeTruthy();
  });

  it("opens every place of the bottom bar", async () => {
    fakeApi(tisha);
    await openApp("/home");
    await screen.findByRole("header", { name: /, Tisha$/ });
    for (const [place, path] of [["To-dos", "/todos"], ["Add", "/add"], ["Groups", "/groups"], ["Money", "/money"], ["Home", "/home"]] as const) {
      await fireEvent.press(screen.getAllByLabelText(place).at(-1)!);
      expect(screen).toHavePathname(path);
    }
  });

  it("keeps To-dos marked for calendar, projects and habits", async () => {
    fakeApi(tisha);
    await openApp("/habits");
    const [todos] = await screen.findAllByRole("tab", { name: "To-dos" });
    expect(todos).toBeSelected();
    expect(screen.getByRole("tab", { name: "Habits" })).toBeSelected();
  });

  // On Android another part does this. The pictures from the emulator show it.
  if (Platform.OS === "ios") {
    it.each([["light", "dark"], ["dark", "light"]] as const)("has a clock that can be read, in the %s theme", async (theme, letters) => {
      jest.mocked(useColorScheme).mockReturnValue(theme);
      fakeApi(tisha);
      await openApp("/calendar");
      const projects = await screen.findByRole("tab", { name: "Projects" });
      expect(clockOnIphone()).toBe(letters);
      await fireEvent.press(projects);
      expect(clockOnIphone()).toBe("dark");
      await fireEvent.press(screen.getByRole("tab", { name: "Calendar" }));
      expect(clockOnIphone()).toBe(letters);
      jest.mocked(useColorScheme).mockReturnValue("light");
    });
  }

  it.each([
    ["/", "Life Pulse"],
    ["/signup", "Sign up"],
    ["/login", "Log in"],
    ["/forgot", "New password"],
    ["/phone", "What works on this phone"],
    ["/nowhere", "This page does not exist"],
  ])("%s shows its name to everybody: %s", async (path, name) => {
    fakeApi(null);
    await openApp(path);
    expect(screen.getByRole("header", { name })).toBeTruthy();
  });

  it.each([
    ["/todos", "To-dos"],
    ["/todos/new", "New to-do"],
    ["/calendar", monthText(dayIn(tisha.timeZone, new Date()))],
    ["/projects", "Projects"],
    ["/projects/new", "New project"],
    ["/habits", "Habits"],
    ["/groups", "Groups"],
    ["/groups/new", "New group"],
    ["/groups/join", "Join a group"],
    ["/search", "Search"],
    ["/design", "Building blocks"],
    ["/settings", "Settings"],
    ["/settings/password", "Change password"],
    ["/settings/delete", "Delete account"],
    ["/settings/currency", "Currency"],
    ["/settings/time-zone", "Time zone"],
    ["/settings/emails", "Emails"],
    ["/settings/blocked", "Blocked people"],
    ["/settings/categories", "Categories"],
  ])("%s is only for somebody who is logged in: %s", async (path, name) => {
    fakeApi(tisha).routes["GET /demo/emails"] = ok({ emails: [] });
    await openApp(path);
    expect(await screen.findByRole("header", { name })).toBeTruthy();
    await screen.unmount();

    fakeApi(null);
    await openApp(path);
    expect(await screen.findByRole("header", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByRole("header", { name })).toBeNull();
  });

  it("goes to Home from a page that a link has opened, because there is nothing before it", async () => {
    fakeApi(nadia);
    await openApp("/calls");
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(screen).toHavePathname("/home");
  });
});
