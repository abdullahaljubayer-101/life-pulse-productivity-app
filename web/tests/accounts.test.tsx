import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, nadia, ok, openApp, refused, signedIn, tisha } from "./open-app.tsx";

const codeId = "0b8f7c0e-2f0a-4c11-9a51-7d1f6f1f0a11";
const wrongCode = refused(400, "wrong_code", "This code is wrong.", { code: "This code is wrong." });

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the demo", () => {
  it("opens with one tap, says when it ends, and can be left", async () => {
    const api = fakeApi(null);
    api.routes["POST /demo"] = () => {
      api.profile = nadia;
      return signedIn()();
    };
    await openApp("/");
    press("Try the demo");
    await heading(/, Nadia$/);
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    expect(api.sent).toMatchObject([{ route: "POST /demo", body: { timeZone }, headers: { "X-Life-Pulse": "1" } }]);
    expect(screen.getByText("Your private demo, until Thursday at 6:40 pm.")).toBeTruthy();

    press("Leave the demo");
    expect(await screen.findByText("You have left the demo. Its data is deleted.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try the demo" })).toBeTruthy();
  });

  it("says when it is full", async () => {
    fakeApi(null).routes["POST /demo"] = refused(429, "demo_full", "The demo is full right now.");
    await openApp("/");
    press("Try the demo");
    expect((await screen.findByRole("alert")).textContent).toBe("The demo is full right now.");
  });

  it("that is over goes back to the start and says so", async () => {
    const api = fakeApi(nadia);
    api.routes["GET /demo/emails"] = refused(401, "not_signed_in", "Please log in first.");
    await openApp("/settings/emails");
    api.profile = null;
    expect(await screen.findByText("Your demo is over and its data is deleted. You can start a new one.")).toBeTruthy();
  });
});

describe("a page that needs a log-in", () => {
  it("is not shown to a stranger, and comes back after the log-in", async () => {
    const api = fakeApi(null);
    const { pathNow } = await openApp("/groups");
    await heading("Log in");
    expect(screen.getByRole("status").textContent).toBe("Please log in first.");
    expect(screen.queryByText("Not built yet")).toBeNull();

    api.routes["POST /auth/sign-in"] = refused(400, "wrong_credentials", "The email or the password is wrong.");
    type("Email", "tisha@example.com");
    type("Password", "wrong");
    press("Log in");
    expect((await screen.findByRole("alert")).textContent).toBe("The email or the password is wrong.");

    api.routes["POST /auth/sign-in"] = () => {
      api.profile = tisha;
      return signedIn()();
    };
    press("Log in");
    await heading("Groups");
    expect(pathNow()).toBe("/groups");
  });

  it("closes as soon as the API says that the session is over", async () => {
    const api = fakeApi(tisha);
    await openApp("/settings");
    await heading("Settings");
    api.profile = null;
    api.routes["GET /me/export"] = refused(401, "not_signed_in", "Please log in first.");
    press("Download my data");
    await heading("Log in");
  });
});

describe("logging in", () => {
  it("shows somebody with a login from another app their profile first", async () => {
    const api = fakeApi(null);
    api.routes["POST /auth/sign-in"] = () => {
      api.profile = tisha;
      return signedIn(true)();
    };
    await openApp("/login");
    type("Email", "tisha@example.com");
    type("Password", "right password 1");
    press("Log in");
    await heading("Settings");
    expect(screen.getByText(/Please check your name/)).toBeTruthy();
  });

  it("is not needed twice", async () => {
    fakeApi(tisha);
    await openApp("/login");
    expect(await screen.findByRole("heading", { name: "You are logged in as Tisha" })).toBeTruthy();
    expect(screen.queryByLabelText("Password")).toBeNull();
  });
});

describe("signing up", () => {
  it("checks the inputs before anything is sent, and goes to the first problem", async () => {
    const api = fakeApi(null);
    await openApp("/signup");
    type("Email", "nadia@example");
    press("Send the code");
    expect(errorOf("Name")).toBe("Please enter your name.");
    expect(errorOf("Email")).toBe("Please enter a whole email address, like nadia@example.com.");
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    expect(api.sent).toEqual([]);
  });

  it("goes from the code to the password, also after the page was closed in between", async () => {
    const api = fakeApi(null);
    api.routes["POST /auth/sign-up"] = ok({ codeId });
    await openApp("/signup");
    type("Name", " Tisha ");
    type("Email", "Tisha@example.com");
    press("Send the code");
    expect(await screen.findByText(/on its way to tisha@example.com/)).toBeTruthy();

    await openApp("/signup");
    api.routes["POST /auth/sign-up/confirm"] = wrongCode;
    type("Code from the email", "111 111");
    press("Go on");
    await waitFor(() => expect(errorOf("Code from the email")).toBe("This code is wrong."));

    api.routes["POST /auth/sign-up/confirm"] = ok({ next: "choose_password" });
    type("Code from the email", "123 456");
    press("Go on");
    expect(await screen.findByLabelText("Password")).toBeTruthy();
    type("Password", "short");
    press("Make my account");
    expect(errorOf("Password")).toBe("Please use at least 10 characters.");

    api.routes["POST /auth/sign-up/confirm"] = () => {
      api.profile = tisha;
      return signedIn(true)();
    };
    type("Password", "long enough 1");
    press("Make my account");
    await heading(/, Tisha$/);
    expect(api.sent.at(-1)!.body).toEqual({ codeId, code: "123456", password: "long enough 1" });
    expect(sessionStorage).toHaveLength(0);
  });

  it("says below the form when the code got too old during the choice of a password", async () => {
    const api = fakeApi(null);
    sessionStorage.setItem("waiting-code:sign-up", JSON.stringify({ codeId, email: "tisha@example.com", name: "Tisha" }));
    api.routes["POST /auth/sign-up/confirm"] = ok({ next: "choose_password" });
    await openApp("/signup");
    type("Code from the email", "123456");
    press("Go on");
    await screen.findByLabelText("Password");
    api.routes["POST /auth/sign-up/confirm"] = wrongCode;
    type("Password", "long enough 1");
    press("Make my account");
    expect((await screen.findByRole("alert")).textContent).toBe("This code is wrong.");

    const newId = "9d2f7c0e-2f0a-4c11-9a51-7d1f6f1f0a22";
    api.routes["POST /auth/sign-up"] = ok({ codeId: newId });
    press("Send a new code");
    await screen.findByLabelText("Code from the email");
    expect(api.sent.at(-1)).toMatchObject({ body: { email: "tisha@example.com", name: "Tisha" } });
    press("Use another email");
    expect(screen.getByLabelText("Name")).toBeTruthy();
  });
});

it("a forgotten password is replaced with a code", async () => {
  const api = fakeApi(null);
  api.routes["POST /auth/forgot"] = ok({ codeId });
  await openApp("/login");
  await heading("Log in");
  follow("Forgot your password?");
  await heading("New password");
  type("Email", "tisha@example.com");
  press("Send the code");
  expect(await screen.findByText(/^If tisha@example.com has a login, a code is on its way/)).toBeTruthy();

  api.routes["POST /auth/reset"] = () => {
    api.profile = tisha;
    return signedIn()();
  };
  type("Code from the email", "123456");
  type("New password", "long enough 1");
  press("Save and log in");
  await heading(/, Tisha$/);
  expect(api.sent.at(-1)!.body).toEqual({ codeId, code: "123456", password: "long enough 1" });
});
