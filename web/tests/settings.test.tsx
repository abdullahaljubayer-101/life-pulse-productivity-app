import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, held, nadia, ok, openApp, refused, tisha } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

async function openSettings(profile = tisha) {
  const api = fakeApi(profile);
  await openApp("/settings");
  await heading("Settings");
  return api;
}
const shownTheme = () => document.documentElement.dataset.theme;

describe("the settings", () => {
  it("change the theme at once, also for the next visit", async () => {
    const api = await openSettings();
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    await waitFor(() => expect([shownTheme(), localStorage.getItem("theme")]).toEqual(["dark", "dark"]));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(api.sent).toMatchObject([{ route: "PATCH /me", body: { theme: "dark" } }]);
  });

  it("go back to what counts when something could not be saved", async () => {
    const api = await openSettings();
    api.routes["PATCH /me"] = refused(503, "unavailable", "The database is not ready.");
    fireEvent.change(screen.getByLabelText("Currency"), { target: { value: "EUR" } });
    expect((await screen.findByRole("alert")).textContent).toBe("The database is not ready.");
    expect(screen.getByLabelText<HTMLSelectElement>("Currency").value).toBe("BDT");
  });

  it("change the name everywhere on the page", async () => {
    await openSettings();
    type("Name", "Tisha Karim");
    press("Save the name");
    expect(await screen.findByRole("link", { name: /^Tisha Karim ?Settings$/ })).toBeTruthy();
    type("Name", " ");
    press("Save the name");
    expect(errorOf("Name")).toBe("Please enter your name.");
  });

  it("show what the clock says in another time zone", async () => {
    await openSettings();
    fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Europe/Dublin" } });
    expect(await screen.findByText(/^In Dublin it is \d+:\d\d [ap]m now\.$/)).toBeTruthy();
  });

  it("say plainly what is not built yet", async () => {
    await openSettings();
    expect(screen.getByText(/Messages from the server are not built yet\.$/)).toBeTruthy();
  });

  it("remove a photo", async () => {
    const api = await openSettings({ ...tisha, photoUrl: "data:image/webp;base64,AAAA" });
    api.routes["DELETE /me/photo"] = ok({ ...tisha, photoUrl: null });
    press("Remove photo");
    expect(await screen.findByRole("button", { name: "Add a photo" })).toBeTruthy();
  });

  it("ask once for a new link when the one to the photo is over", async () => {
    const [old, fresh] = ["https://photos.example.com/1?token=old", "https://photos.example.com/1?token=new"];
    const api = await openSettings({ ...tisha, photoUrl: old });
    const asked = () => vi.mocked(fetch).mock.calls.filter(([address]) => address === "/api/session").length;
    const photos = () => [...document.querySelectorAll("img")].map(({ src }) => src);
    api.profile = { ...tisha, photoUrl: fresh };
    for (const photo of document.querySelectorAll("img")) fireEvent.error(photo);
    await waitFor(() => expect(photos()).toEqual([fresh, fresh]));
    expect(asked()).toBe(2);

    // The storage does not answer at all. Then the letter stays, and nobody asks again and again.
    for (const photo of document.querySelectorAll("img")) fireEvent.error(photo);
    await waitFor(() => expect(photos()).toEqual([]));
    expect(asked()).toBe(2);
  });

  it("log out on all devices, and forget the theme of this person", async () => {
    const api = await openSettings({ ...tisha, theme: "dark" });
    await waitFor(() => expect(shownTheme()).toBe("dark"));
    api.routes["POST /auth/sign-out-everywhere"] = ok({ done: true });
    api.profile = null;
    press("Log out on all devices");
    expect(await screen.findByText("You are logged out on all devices.")).toBeTruthy();
    expect(shownTheme()).toBeUndefined();
  });
});

describe("quick changes", () => {
  const theme = () => screen.getByRole<HTMLInputElement>("radio", { name: "Dark" }).checked;
  const currency = () => screen.getByLabelText<HTMLSelectElement>("Currency").value;
  const zone = () => screen.getByLabelText<HTMLSelectElement>("Time zone").value;
  const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const changesOf = (api: ReturnType<typeof fakeApi>) => api.sent.map(({ body }) => body);

  /** Three fields at once. The API gets them one after the other. */
  async function changeThree() {
    const api = await openSettings();
    const { answer, waiting } = held();
    api.routes["PATCH /me"] = answer;
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    choose("Currency", "EUR");
    choose("Time zone", "Europe/Dublin");
    await waitFor(() => expect([theme(), currency(), zone()]).toEqual([true, "EUR", "Europe/Dublin"]));
    return { api, waiting };
  }
  const shown = () => [shownTheme(), localStorage.getItem("theme"), currency(), zone()];

  it("of three fields all stay, also when each answer holds old values of the others", async () => {
    const { api, waiting } = await changeThree();
    for (const [place, change] of [{ theme: "dark" }, { currency: "EUR" }, { timeZone: "Europe/Dublin" }].entries()) {
      await waitFor(() => expect(waiting).toHaveLength(place + 1));
      // Exactly what the first version of the API did: the person from the start of the request, and this one change.
      waiting[place]!.go(ok({ ...tisha, ...change }));
      expect(shown()).toEqual(["dark", "dark", "EUR", "Europe/Dublin"]);
    }
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(shown()).toEqual(["dark", "dark", "EUR", "Europe/Dublin"]);
    expect(changesOf(api)).toEqual([{ theme: "dark" }, { currency: "EUR" }, { timeZone: "Europe/Dublin" }]);
  });

  it("of the same field are sent in order, and the last one counts", async () => {
    const api = await openSettings();
    const { answer, waiting } = held();
    api.routes["PATCH /me"] = answer;
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    await waitFor(() => expect(shownTheme()).toBe("light"));
    expect(changesOf(api)).toEqual([{ theme: "dark" }]);
    waiting[0]!.go(ok({ ...tisha, theme: "dark" }));
    await waitFor(() => expect(waiting).toHaveLength(2));
    // The answer to the first tap does not switch the theme back for a moment.
    expect(shownTheme()).toBe("light");
    waiting[1]!.go(ok({ ...tisha, theme: "light" }));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect([shownTheme(), localStorage.getItem("theme")]).toEqual(["light", "light"]);
  });

  it("stay when an answer comes that is older than they are", async () => {
    const api = await openSettings();
    const { answer: session, waiting: sessions } = held();
    const { answer, waiting } = held();
    Object.assign(api.routes, { "GET /session": session, "PATCH /me": answer });
    // Coming back to the page asks who is logged in, and this answer takes its time.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 120_000 });
    window.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(sessions).toHaveLength(1));
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    await waitFor(() => expect(waiting).toHaveLength(1));
    waiting[0]!.go(ok({ ...tisha, theme: "dark" }));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    sessions[0]!.go(ok({ profile: tisha }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(shownTheme()).toBe("dark");
    vi.useRealTimers();
  });

  it("go back alone when one of them fails, and the page says why until the next change", async () => {
    const { api, waiting } = await changeThree();
    waiting[0]!.go(ok({ ...tisha, theme: "dark" }));
    await waitFor(() => expect(waiting).toHaveLength(2));
    waiting[1]!.go(refused(503, "unavailable", "The database is not ready."));
    await waitFor(() => expect(waiting).toHaveLength(3));
    await waitFor(() => expect(shown()).toEqual(["dark", "dark", "BDT", "Europe/Dublin"]));
    api.profile = { ...tisha, theme: "dark", timeZone: "Europe/Dublin" };
    waiting[2]!.go(ok(api.profile));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("The database is not ready.");
    expect(shown()).toEqual(["dark", "dark", "BDT", "Europe/Dublin"]);

    choose("Currency", "INR");
    await waitFor(() => expect(waiting).toHaveLength(4));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    waiting[3]!.go(refused(503, "unavailable", "The database is not ready."));
    expect((await screen.findByRole("alert")).textContent).toBe("The database is not ready.");
    press("Close the message");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("stay when a photo or a name is saved with an older theme in its answer", async () => {
    const api = await openSettings({ ...tisha, photoUrl: "data:image/webp;base64,AAAA" });
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    await screen.findByText("Saved.");
    api.routes["DELETE /me/photo"] = ok({ ...tisha, photoUrl: null });
    press("Remove photo");
    expect(await screen.findByRole("button", { name: "Add a photo" })).toBeTruthy();
    expect(shownTheme()).toBe("dark");
    api.routes["PATCH /me"] = ok({ ...tisha, name: "Tisha K" });
    type("Name", "Tisha K");
    press("Save the name");
    expect(await screen.findByRole("link", { name: /^Tisha K ?Settings$/ })).toBeTruthy();
    expect(shownTheme()).toBe("dark");
  });
});

describe("the password", () => {
  it("is changed, and a wrong one is explained at its input", async () => {
    const api = await openSettings();
    follow("Change password");
    await heading("Change password");
    api.routes["PUT /me/password"] = refused(400, "invalid_input", "No.", { currentPassword: "This is not your password." });
    type("Password now", "wrong");
    type("New password", "long enough 1");
    press("Save the password");
    await waitFor(() => expect(errorOf("Password now")).toBe("This is not your password."));

    api.routes["PUT /me/password"] = ok({ done: true });
    press("Save the password");
    expect(await screen.findByText("Your password is changed. All other devices are logged out.")).toBeTruthy();
  });
});

describe("deleting the account", () => {
  it("says before what goes and what stays, and needs the password", async () => {
    const api = await openSettings();
    follow("Delete account");
    await heading("Delete account");
    expect(screen.getByText(/^This removes your profile/)).toBeTruthy();
    expect(screen.getByText(/^Your login stays, because it also opens the other apps/)).toBeTruthy();
    press("Delete everything");
    expect(errorOf("Your password")).toBe("Please enter your password.");
    expect(api.sent).toEqual([]);

    api.routes["POST /me/delete"] = ok({ done: true });
    api.profile = null;
    type("Your password", "right password 1");
    press("Delete everything");
    expect(await screen.findByText("Everything that you had in Life Pulse is deleted.")).toBeTruthy();
  });
});

it("a visitor of the demo sees why there is no password, and the emails that others get", async () => {
  const api = await openSettings(nadia);
  api.routes["GET /demo/emails"] = ok({
    emails: [{ when: "You sign up", subject: "123456 is your code", title: "Welcome", lines: ["One line."], code: "123456", note: "A note." }],
  });
  expect(screen.getByText(/^The demo has no password and sends no emails/)).toBeTruthy();
  for (const name of ["Change password", "Delete account"]) expect(screen.queryByRole("link", { name })).toBeNull();
  follow("See the emails");
  expect(await screen.findByRole("heading", { name: "You sign up" })).toBeTruthy();
  expect(screen.getByText("123456")).toBeTruthy();
});
