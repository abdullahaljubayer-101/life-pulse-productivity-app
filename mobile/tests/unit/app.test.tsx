import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { openApp } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const json = (body: object, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);
const clockOnIphone = () => JSON.stringify(screen.toJSON()).match(/"statusBarStyle":"(\w+)"/)?.[1];
const healthy = () => json({ status: "ok", database: "postgres", uptimeSeconds: 1 });

describe(`the app on ${Platform.OS}`, () => {
  it("shows at once that the server is being asked, and then that it is ready", async () => {
    let finish: (answer: Response) => void = () => undefined;
    const ask = await openApp("/home", () => new Promise((resolve) => (finish = resolve)));
    expect(screen.getByLabelText("Waking up the server. This can take a few seconds.")).toBeTruthy();
    expect(ask.mock.calls[0]?.[0]).toBe("https://life-pulse-web.vercel.app/api/health");
    expect(ask.mock.calls[0]?.[1]?.headers).toEqual({ "X-App-Version": "0.1.0" });

    finish(await healthy());
    expect(await screen.findByText("The server is ready.")).toBeTruthy();
  });

  it("shows the words of the API when this app is too old", async () => {
    const message = "This version of the app is too old. Please install the new one.";
    await openApp("/home", () => json({ error: { code: "update_required", message, fields: {}, requestId: "1" } }, 426));
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it("opens every place of the bottom bar", async () => {
    await openApp("/home", healthy);
    for (const [place, path] of [["To-dos", "/todos"], ["Add", "/add"], ["Groups", "/groups"], ["Money", "/money"], ["Home", "/home"]] as const) {
      await fireEvent.press(screen.getAllByLabelText(place).at(-1)!);
      expect(screen).toHavePathname(path);
    }
  });

  it("keeps To-dos marked for calendar, projects and habits", async () => {
    await openApp("/habits", healthy);
    const [todos] = screen.getAllByRole("tab", { name: "To-dos" });
    expect(todos).toBeSelected();
    expect(screen.getByRole("tab", { name: "Habits" })).toBeSelected();
  });

  // On Android another part does this. The pictures from the emulator show it.
  if (Platform.OS === "ios") {
    it("has a clock that can be read on a coloured block, also in the dark theme", async () => {
      await openApp("/calendar", healthy);
      expect(clockOnIphone()).toBe("auto");
      await fireEvent.press(screen.getByRole("tab", { name: "Projects" }));
      expect(clockOnIphone()).toBe("dark");
      await fireEvent.press(screen.getByRole("tab", { name: "Calendar" }));
      expect(clockOnIphone()).toBe("auto");
    });
  }

  it.each([
    ["/", "Life Pulse"],
    ["/calendar", "Calendar"],
    ["/projects", "Projects"],
    ["/design", "Building blocks"],
    ["/nowhere", "This page does not exist"],
  ])("%s shows its name: %s", async (path, name) => {
    await openApp(path, healthy);
    expect(screen.getByRole("header", { name })).toBeTruthy();
  });

  it("goes to Home from a page that a link has opened, because there is nothing before it", async () => {
    await openApp("/calls", healthy);
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(screen).toHavePathname("/home");
  });
});
