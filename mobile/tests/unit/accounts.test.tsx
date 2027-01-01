import { accountTexts } from "@life-pulse/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { fakeApi, nadia, ok, openApp, refused, safePlace, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const codeId = "0b8f7c0e-2f0a-4c11-9a51-7d1f6f1f0a11";
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const press = (name: string) => fireEvent.press(screen.getByText(name));
const homeOf = (name: string) => screen.findByRole("header", { name: new RegExp(`, ${name}$`) });

describe(`accounts on ${Platform.OS}`, () => {
  it("the demo opens with one tap, is there again at the next start, and can be left", async () => {
    const api = fakeApi(null);
    api.routes["POST /demo"] = api.letIn(nadia);
    await openApp("/");
    await press("Try the demo");
    await homeOf("Nadia");
    expect(api.sent[0]).toMatchObject({ route: "POST /demo", body: { timeZone: expect.any(String) as string } });
    expect(Object.fromEntries(safePlace)).toMatchObject({ session: "token-of-this-session" });
    await screen.unmount();

    await openApp("/");
    await homeOf("Nadia");
    expect(screen.getByText(accountTexts.demoEnds(nadia.demo!.endsAt, nadia.timeZone))).toBeTruthy();
    await press("Leave the demo");
    expect(await screen.findByText("You have left the demo. Its data is deleted.")).toBeTruthy();
    expect(safePlace.has("session")).toBe(false);
  });

  it("a demo that is over goes back to the start and says so", async () => {
    const api = fakeApi(nadia);
    await openApp("/settings");
    await screen.findByText("Save my data");
    api.routes["GET /me/export"] = refused(401, "not_signed_in", "Please log in first.");
    await press("Save my data");
    expect(await screen.findByText("Your demo is over and its data is deleted. You can start a new one.")).toBeTruthy();
    expect(safePlace.has("session")).toBe(false);
  });

  it("says when the demo is full", async () => {
    fakeApi(null).routes["POST /demo"] = refused(429, "demo_full", "The demo is full right now.");
    await openApp("/");
    await press("Try the demo");
    expect(await screen.findByText("The demo is full right now.")).toBeTruthy();
  });

  it("a sign-up goes from the code to the password, also after the phone has stopped the app in between", async () => {
    const api = fakeApi(null);
    await openApp("/signup");
    await press("Send the code");
    expect(screen.getByText("Please enter your name.")).toBeTruthy();
    expect(api.sent).toEqual([]);

    api.routes["POST /auth/sign-up"] = ok({ codeId });
    await type("Name", "Tisha");
    await type("Email", "Tisha@example.com");
    await press("Send the code");
    expect(await screen.findByText(/on its way to tisha@example.com/)).toBeTruthy();
    await screen.unmount();

    await openApp("/signup");
    api.routes["POST /auth/sign-up/confirm"] = refused(400, "wrong_code", "Wrong.", { code: "This code is wrong." });
    await type("Code from the email", "111111");
    await press("Go on");
    expect(await screen.findByText("This code is wrong.")).toBeTruthy();
    api.routes["POST /auth/sign-up/confirm"] = ok({ next: "choose_password" });
    await type("Code from the email", "123456");
    await press("Go on");
    await screen.findByText("The code is right. Now choose a password.");

    api.routes["POST /auth/sign-up/confirm"] = api.letIn(tisha, true);
    await type("Password", "long enough 1");
    await press("Make my account");
    await homeOf("Tisha");
    const { body } = api.sent.findLast(({ route }) => route.startsWith("POST /auth"))!;
    expect(body).toEqual({ codeId, code: "123456", password: "long enough 1" });
    expect(Object.fromEntries(safePlace)).toMatchObject({ session: "token-of-this-session", device: "token-of-this-phone" });
    expect(safePlace.has("code-sign-up")).toBe(false);
  });

  it("a log-in explains what is wrong, and shows somebody with a login from another app the settings first", async () => {
    const api = fakeApi(null);
    api.routes["POST /auth/sign-in"] = refused(400, "wrong_credentials", "The email or the password is wrong.");
    await openApp("/login");
    await type("Email", "tisha@example.com");
    await type("Password", "wrong");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("The email or the password is wrong.")).toBeTruthy();

    api.routes["POST /auth/sign-in"] = api.letIn(tisha, true);
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText(/Please check your name/)).toBeTruthy();
  });

  it("a forgotten password is replaced with a code", async () => {
    const api = fakeApi(null);
    api.routes["POST /auth/forgot"] = ok({ codeId });
    api.routes["POST /auth/reset"] = api.letIn(tisha);
    await openApp("/login");
    await press("Forgot your password?");
    await type("Email", "tisha@example.com");
    await press("Send the code");
    await screen.findByText(/^If tisha@example.com has a login/);
    await type("Code from the email", "123456");
    await type("New password", "long enough 1");
    await press("Save and log in");
    await homeOf("Tisha");
  });

  it("the first start after an installation knows nobody, also when the phone has kept the old values", async () => {
    const api = fakeApi(tisha);
    await openApp("/", { isFirstStart: true });
    expect(await screen.findByText("Try the demo")).toBeTruthy();
    await waitFor(() => expect(safePlace.size).toBe(0));
    expect(api.sent).toEqual([]);
  });
});
