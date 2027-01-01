import type { Profile } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { File } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import { shareAsync } from "expo-sharing";
import { Appearance, Platform } from "react-native";
import { fakeApi, held, nadia, ok, openApp, refused, safePlace, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));
const mockResize = jest.fn();
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: (size: object) => void mockResize(size),
      renderAsync: () => Promise.resolve({ saveAsync: () => Promise.resolve({ uri: "file:///mock/cache/small.jpg" }) }),
    }),
  },
}));

const press = (name: string) => fireEvent.press(screen.getByText(name));
const chosenPhoto = jest.mocked(launchImageLibraryAsync);

async function openSettings(profile: Profile = tisha) {
  const api = fakeApi(profile);
  await openApp("/settings");
  await screen.findByRole("header", { name: "Settings" });
  return api;
}

describe(`the settings on ${Platform.OS}`, () => {
  it("change the theme at once, also for the next start", async () => {
    const setTheme = jest.spyOn(Appearance, "setColorScheme");
    const api = await openSettings();
    await press("Dark");
    await waitFor(() => expect(setTheme).toHaveBeenLastCalledWith("dark"));
    expect(safePlace.get("theme")).toBe("dark");
    expect(api.sent.at(-1)).toMatchObject({ route: "PATCH /me", body: { theme: "dark" } });
    setTheme.mockRestore();
  });

  it("change the currency and the time zone in their lists", async () => {
    const api = await openSettings();
    await fireEvent.press(screen.getByLabelText("Currency, Bangladeshi taka (৳)"));
    await press("Euro (€)");
    await fireEvent.press(await screen.findByLabelText("Time zone, Dhaka"));
    expect(screen.getByLabelText("Search a city")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search a city"), "dub");
    expect(screen.queryByText("Berlin")).toBeNull();
    await press("Dublin");
    expect(await screen.findByLabelText("Time zone, Dublin")).toBeTruthy();
    expect(api.profile).toMatchObject({ currency: "EUR", timeZone: "Europe/Dublin" });
  });

  it("go back to what counts when something could not be saved", async () => {
    const api = await openSettings();
    api.routes["PATCH /me"] = refused(503, "unavailable", "The database is not ready.");
    await press("Dark");
    expect(await screen.findByText("The database is not ready.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Like my phone" })).toBeChecked();
  });

  it("keep every quick change, whatever the answers say about the other ones", async () => {
    const api = await openSettings();
    const { answer, waiting } = held();
    api.routes["PATCH /me"] = answer;
    await press("Dark");
    await fireEvent.press(screen.getByLabelText("Currency, Bangladeshi taka (৳)"));
    await press("Euro (€)");
    expect(waiting.map(({ body }) => body)).toEqual([{ theme: "dark" }]);
    // Each answer has old values of the other field, like the first version of the API gave them.
    await act(() => Promise.resolve(waiting[0]!.go(ok({ ...tisha, theme: "dark" }))));
    await waitFor(() => expect(waiting).toHaveLength(2));
    await act(() => Promise.resolve(waiting[1]!.go(ok({ ...tisha, currency: "EUR" }))));
    expect(await screen.findByLabelText("Currency, Euro (€)")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(safePlace.get("theme")).toBe("dark");
  });

  it("put back only the one that failed", async () => {
    const api = await openSettings();
    const { answer, waiting } = held();
    api.routes["PATCH /me"] = answer;
    await press("Dark");
    await press("Light");
    await act(() => Promise.resolve(waiting[0]!.go(ok({ ...tisha, theme: "dark" }))));
    await waitFor(() => expect(waiting).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Light" })).toBeChecked());
    api.profile = { ...tisha, theme: "dark" };
    await act(() => Promise.resolve(waiting[1]!.go(refused(503, "unavailable", "The database is not ready."))));
    expect(await screen.findByText("The database is not ready.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    await fireEvent.press(screen.getByLabelText("Close the message"));
    await waitFor(() => expect(screen.queryByText("The database is not ready.")).toBeNull());
  });

  it("send a small photo, and nothing when nobody chose one", async () => {
    const api = await openSettings();
    chosenPhoto.mockResolvedValueOnce({ canceled: true, assets: null });
    await press("Add a photo");
    expect(api.sent.filter(({ route }) => route.includes("photo"))).toEqual([]);

    new File("file:///mock/cache/small.jpg").create({ overwrite: true });
    chosenPhoto.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///big.heic", width: 3024, height: 4032 }] } as never);
    api.routes["PUT /me/photo"] = ok({ ...tisha, photoUrl: "https://photos.example.com/1" });
    await press("Add a photo");
    expect(await screen.findByText("Change photo")).toBeTruthy();
    expect(mockResize).toHaveBeenCalledWith({ height: 1024 });
    const { body, headers } = api.sent.at(-1)!;
    expect(body).toBeInstanceOf(FormData);
    // The phone writes this header itself, because it holds the border between the parts.
    expect(headers).not.toHaveProperty("Content-Type");
  });

  it("ask once for a new link when the one to the photo is over", async () => {
    const api = await openSettings({ ...tisha, photoUrl: "https://photos.example.com/1?token=old" });
    const photo = () => screen.queryAllByTestId("photo", { includeHiddenElements: true });
    const asked = () => api.sent.filter(({ route }) => route === "GET /session").length;
    api.profile = { ...tisha, photoUrl: "https://photos.example.com/1?token=new" };
    await fireEvent(photo()[0]!, "error");
    await waitFor(() => expect(photo()[0]!.props.source).toEqual({ uri: api.profile!.photoUrl }));
    expect(asked()).toBe(2);
    await fireEvent(photo()[0]!, "error");
    expect(photo()).toEqual([]);
    expect(asked()).toBe(2);
  });

  it("hand the data to the share menu of the phone", async () => {
    const api = await openSettings();
    api.routes["GET /me/export"] = ok({
      app: "Life Pulse",
      exportedAt: "2026-12-31T06:00:00.000Z",
      profile: { ...tisha },
      photo: null,
      todos: [],
      projects: [],
      categories: [],
      habits: [],
      money: { entries: [], budgets: [], categories: [] },
      groups: [],
    });
    await press("Save my data");
    await waitFor(() => expect(shareAsync).toHaveBeenCalled());
    const [address] = jest.mocked(shareAsync).mock.calls[0]!;
    expect(address).toMatch(/life-pulse-2026-12-31\.json$/);
    expect(new File(address).textSync()).toContain("tisha@example.com");
  });

  it("change the password, and explain a wrong one", async () => {
    const api = await openSettings();
    await press("Change password");
    api.routes["PUT /me/password"] = refused(400, "invalid_input", "No.", { currentPassword: "This is not your password." });
    await fireEvent.changeText(screen.getByLabelText("Password now"), "wrong");
    await fireEvent.changeText(screen.getByLabelText("New password"), "long enough 1");
    await press("Save the password");
    expect(await screen.findByText("This is not your password.")).toBeTruthy();
    api.routes["PUT /me/password"] = ok({ done: true });
    await press("Save the password");
    expect(await screen.findByText("Your password is changed. All other devices are logged out.")).toBeTruthy();
  });

  it("delete the account only with the password, and say before what stays", async () => {
    const api = await openSettings();
    await press("Delete account");
    expect(screen.getByText(/^Your login stays, because it also opens the other apps/)).toBeTruthy();
    await press("Delete everything");
    expect(screen.getByText("Please enter your password.")).toBeTruthy();
    api.routes["POST /me/delete"] = ok({ done: true });
    await fireEvent.changeText(screen.getByLabelText("Your password"), "right password 1");
    await press("Delete everything");
    expect(await screen.findByText("Everything that you had in Life Pulse is deleted.")).toBeTruthy();
    expect(safePlace.has("session")).toBe(false);
  });

  it("log out on all devices", async () => {
    const api = await openSettings();
    api.routes["POST /auth/sign-out-everywhere"] = ok({ done: true });
    await press("Log out on all devices");
    expect(await screen.findByText("You are logged out on all devices.")).toBeTruthy();
  });

  it("tell a visitor of the demo why there is no password", async () => {
    await openSettings(nadia);
    expect(screen.getByText(/^The demo has no password and sends no emails/)).toBeTruthy();
    expect(screen.queryByText("Delete account")).toBeNull();
    expect(screen.getByText("See the emails")).toBeTruthy();
  });
});
