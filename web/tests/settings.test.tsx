import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, nadia, ok, openApp, refused, tisha } from "./open-app.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

async function openSettings(profile = tisha) {
  const api = fakeApi(profile);
  openApp("/settings");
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
    expect(screen.getByText(/They are not built yet\.$/)).toBeTruthy();
  });

  it("remove a photo", async () => {
    const api = await openSettings({ ...tisha, photoUrl: "data:image/webp;base64,AAAA" });
    api.routes["DELETE /me/photo"] = ok({ ...tisha, photoUrl: null });
    press("Remove photo");
    expect(await screen.findByRole("button", { name: "Add a photo" })).toBeTruthy();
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
