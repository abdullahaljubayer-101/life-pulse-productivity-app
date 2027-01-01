import { ApiError, dayIn, newId, type Profile } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { openDatabaseSync } from "expo-sqlite";
import { AppState, Platform } from "react-native";
import { aHabit } from "../../../shared/tests/fake-plans.ts";
import { phone } from "../../src/features/offline/phone.ts";
import { database, network, reminders } from "./native-parts.ts";
import { allSent, fakeApi, nadia, openApp, refused, safePlace, tisha } from "./open-app.ts";

const press = (name: string) => fireEvent.press(screen.getByText(name));
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const homeOf = (name: string) => screen.findByRole("header", { name: new RegExp(`, ${name}$`) });
const rafi: Profile = { ...tisha, id: "7e1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e6f", name: "Rafi", email: "rafi@example.com" };

type Api = ReturnType<typeof fakeApi>;

/** Nothing gets through, and the phone knows it. */
function goOffline(api: Api) {
  const { routes } = api;
  api.routes = new Proxy(routes, { get: () => () => Promise.reject(new TypeError("Network request failed")) });
  network.change(false);
  return async (answers: Api["routes"] = {}) => {
    api.routes = { ...routes, ...answers };
    await act(() => Promise.resolve(network.change(true)));
  };
}
const add = (title: string) => act(() => Promise.resolve(phone.change("todo.add", newId(), { title })));
const laterBy = (milliseconds: number) =>
  act(() => {
    jest.advanceTimersByTime(milliseconds);
    return Promise.resolve();
  });
const titles = (api: Api) => api.plans.todos.map(({ title }) => title);

/** All words that are in the file of the phone now. */
function wordsInFile(): string {
  const database = openDatabaseSync("plans.db", { useNewConnection: true });
  const words = ["facts", "saved", "waiting", "not_saved", "chats", "waiting_messages"].map((table) => JSON.stringify(database.getAllSync(`select * from ${table}`)));
  database.closeSync();
  return words.join();
}
const isFileEmpty = () => {
  try {
    return wordsInFile() === "[],[],[],[],[],[]";
  } catch {
    // There is no table in a file that was only made for this question.
    return true;
  }
};

/** Tisha has used the app, and has two changes that are not sent. */
async function leaveWithChanges() {
  const api = fakeApi(tisha);
  await openApp("/home");
  await homeOf("Tisha");
  await waitFor(() => expect(phone.open?.plans.getState().data).not.toBeNull());
  const goOnline = goOffline(api);
  await add("Secret plan");
  await add("Another one");
  return { api, goOnline };
}
/** The API ends the login, for example from another device. */
async function loginEnds(goOnline: ReturnType<typeof goOffline>, api: Api) {
  api.profile = null;
  await goOnline({ "POST /sync": refused(401, "not_signed_in", "Please log in first.") });
  await screen.findByLabelText("Password");
  // The login page is there, and from now on the API answers as always.
  await goOnline();
}
async function logIn(api: Api, person: Profile) {
  api.routes["POST /auth/sign-in"] = api.letIn(person);
  await type("Email", person.email);
  await type("Password", "right password 1");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
}

describe(`a phone without internet on ${Platform.OS}`, () => {
  it("opens with everything that was there, also after a restart, and sends it later once", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await screen.unmount();
    await openApp("/home");
    await homeOf("Tisha");
    expect(phone.open!.plans.getState()).toMatchObject({ waitingCount: 2 });
    await add("After the restart");
    expect(titles(api)).toEqual([]);

    await goOnline();
    await allSent();
    expect(titles(api)).toEqual(["Secret plan", "Another one", "After the restart"]);
    expect(api.changes).toHaveLength(3);
  });

  it("sends what waits when somebody comes back to the app", async () => {
    const api = fakeApi(tisha);
    const change = jest.spyOn(AppState, "addEventListener");
    await openApp("/home");
    await homeOf("Tisha");
    const tell = async (state: "active" | "background") => {
      for (const [name, listener] of change.mock.calls) if (name === "change") await act(() => Promise.resolve(listener(state)));
    };
    await tell("background");
    api.sent = [];
    await add("Made in the background");
    expect(api.changes).toEqual([]);
    await tell("active");
    await allSent();
    expect(titles(api)).toEqual(["Made in the background"]);
  });

  it("starts with the new name and currency that somebody has chosen before", async () => {
    const api = fakeApi(tisha);
    await openApp("/settings/currency");
    await fireEvent.press(await screen.findByRole("radio", { name: /US dollar/ }));
    await waitFor(() => expect(api.profile!.currency).toBe("USD"));
    await screen.unmount();
    goOffline(api);
    await openApp("/settings");
    expect(await screen.findByText(/US dollar/)).toBeTruthy();
  });
});

it(`goes over midnight and into a new month without internet on ${Platform.OS}`, async () => {
  const inDhaka = (time: string) => new Date(`2027-${time}:00+06:00`);
  const moveTo = async (time: string) => {
    jest.setSystemTime(inDhaka(time));
    await laterBy(61_000);
  };
  const firstReminder = () => new Date(Math.min(...[...reminders.planned.values()].map(({ trigger }) => trigger.timestamp)));
  const walk = aHabit({ name: "Walk", reminderTime: "20:00", days: [{ day: "2027-01-29" }, { day: "2027-01-30" }], createdAt: "2027-01-29T00:00:00.000Z" });
  const budget = { month: "2027-01", currency: "BDT" as const };
  jest.useFakeTimers({ now: inDhaka("01-31T23:50") });
  const api = fakeApi(tisha);
  api.plans.habits = [walk];
  reminders.planned.clear();
  await openApp("/home");
  await homeOf("Tisha");
  await allSent();
  const goOnline = goOffline(api);
  await act(() => {
    phone.change("habit.tick", walk.id, { day: "2027-01-31", isDone: true });
    phone.change("budget.set", newId(), { ...budget, amount: 50_000 });
    phone.change("entry.add", newId(), { kind: "spending", amount: 30_000, currency: "BDT", day: "2027-01-31" });
  });
  expect(await screen.findByLabelText("Walk, 3 days in a row")).toBeTruthy();
  expect(screen.getByLabelText("Left to spend, ৳200, ৳300 spent")).toBeTruthy();

  // The new day does not break the streak yet, and the new month starts with the same budget and no spending.
  await moveTo("02-01T00:05");
  expect(await screen.findByLabelText("Left to spend, ৳500, ৳0 spent")).toBeTruthy();
  expect(screen.getByLabelText("Walk, 3 days in a row")).toBeTruthy();
  await act(() => phone.change("habit.tick", walk.id, { day: "2027-02-01", isDone: true }));
  expect(await screen.findByLabelText("Walk, 4 days in a row")).toBeTruthy();
  await waitFor(() => expect(firstReminder()).toEqual(inDhaka("02-02T20:00")));

  // A whole day without a tick ends it.
  await moveTo("02-03T00:05");
  await waitFor(() => expect(screen.queryByLabelText("Walk, 4 days in a row")).toBeNull());
  await waitFor(() => expect(firstReminder()).toEqual(inDhaka("02-03T20:00")));

  await goOnline();
  await allSent();
  expect(api.changes.map(({ kind, at }) => `${kind} ${dayIn("Asia/Dhaka", new Date(at))}`)).toEqual([
    "habit.tick 2027-01-31", "budget.set 2027-01-31", "entry.add 2027-01-31", "habit.tick 2027-02-01",
  ]);
  expect(api.plans.habits[0]!.days.filter(({ count }) => count > 0).map(({ day }) => day)).toEqual(["2027-01-29", "2027-01-30", "2027-01-31", "2027-02-01"]);
});

describe(`the bar and the page "Not saved" on ${Platform.OS}`, () => {
  const refusal = new ApiError("not_allowed", "There is room for 20 habits, with the stopped ones. Please delete some first.");
  const bar = () => screen.findByTestId("offline-bar");
  /** A habit that the API refuses, with a tick that needs it, and a to-do that is fine. */
  async function refuseHabit() {
    const api = fakeApi(tisha);
    await openApp("/home");
    await homeOf("Tisha");
    await allSent();
    api.refuse = ({ kind }) => (kind === "habit.add" ? refusal : null);
    const walk = newId();
    await act(() => {
      phone.change("habit.add", walk, { name: "Walk" });
      phone.change("habit.tick", walk, { day: dayIn("Asia/Dhaka", new Date()), isDone: true });
      phone.change("todo.add", newId(), { title: "Goes on" });
    });
    await allSent();
    return api;
  }

  it("says that there is no internet and how many changes wait, and goes away", async () => {
    const { goOnline } = await leaveWithChanges();
    expect(await bar()).toHaveTextContent("No internet. 2 changes wait.");
    await goOnline();
    await allSent();
    expect(screen.queryByTestId("offline-bar")).toBeNull();
  });

  it("says when only the server cannot be reached, and when the app is too old", async () => {
    const api = fakeApi(tisha);
    const sync = api.routes["POST /sync"]!;
    await openApp("/home");
    await homeOf("Tisha");
    await allSent();
    api.routes["POST /sync"] = () => Promise.reject(new TypeError("Network request failed"));
    await add("One");
    await waitFor(() => expect(screen.getByTestId("offline-bar")).toHaveTextContent("The server cannot be reached. 1 change waits."), { timeout: 8000 });
    api.routes["POST /sync"] = refused(426, "update_required", "Please update the app.");
    await waitFor(() => expect(screen.getByTestId("offline-bar")).toHaveTextContent("Please update the app. 1 change waits."), { timeout: 12_000 });
    // It does not ask again and again. What waits stays on the phone for the new app.
    const before = api.sent.length;
    await laterBy(5 * 60_000);
    expect(api.sent.length).toBe(before);
    api.routes["POST /sync"] = sync;
  });

  it("shows what was refused with its reason, and tries it again in the right order", async () => {
    const api = await refuseHabit();
    expect(titles(api)).toEqual(["Goes on"]);
    expect(await bar()).toHaveTextContent("2 changes could not be saved.");
    await fireEvent.press(await bar());
    expect(await screen.findByText("New habit: Walk")).toBeTruthy();
    expect(screen.getByText(refusal.message)).toBeTruthy();
    expect(screen.getByText("With 1 later change of the same thing.")).toBeTruthy();

    api.changes.splice(0);
    await laterBy(5 * 60_000);
    expect(api.changes).toEqual([]);

    api.refuse = () => null;
    await press("Try again");
    expect(await screen.findByText("Everything is saved")).toBeTruthy();
    await allSent();
    expect(api.changes.map(({ kind }) => kind)).toEqual(["habit.add", "habit.tick"]);
    expect(api.plans.habits).toMatchObject([{ name: "Walk" }]);
  });

  it("deletes it with everything that needs it, after saying how many changes these are", async () => {
    const api = await refuseHabit();
    await fireEvent.press(await bar());
    await screen.findByText("New habit: Walk");
    await press("Delete");
    expect(screen.getByText("Do you want to delete 2 changes? Nobody can bring them back.")).toBeTruthy();
    await press("Delete for ever");
    expect(await screen.findByText("Everything is saved")).toBeTruthy();
    expect(phone.open!.plans.unsentCount).toBe(0);
    expect(api.plans.habits).toEqual([]);
  });

  it("does not offer to send again what is too old", async () => {
    const api = await refuseHabit();
    phone.forget(phone.open!.plans.getState().notSaved[0]!);
    api.refuse = () => new ApiError("too_old", "This has waited for more than 60 days.");
    await add("Old");
    await allSent();
    await fireEvent.press(await bar());
    expect(await screen.findByText("New to-do: Old")).toBeTruthy();
    expect(screen.queryByText("Try again")).toBeNull();
    expect(screen.getByText("Delete")).toBeTruthy();
  });
});

describe(`a problem of the phone itself on ${Platform.OS}`, () => {
  it("keeps the file when it cannot be opened for a moment, and has a button to try again", async () => {
    const { api } = await leaveWithChanges();
    await screen.unmount();
    const { initSync } = database.NativeDatabase.prototype;
    database.NativeDatabase.prototype.initSync = jest.fn(() => {
      throw new Error("Error code 13: database or disk is full");
    });
    await openApp("/home");
    expect(await screen.findByText("This phone cannot open your plans right now. Maybe its storage is full. Nothing is lost.")).toBeTruthy();
    database.NativeDatabase.prototype.initSync = initSync;
    await press("Try again");
    await homeOf("Tisha");
    expect(phone.open!.plans.getState().waitingCount).toBe(2);
    expect(titles(api)).toEqual([]);
  });

  it("makes a new file when the old one is broken", async () => {
    const { goOnline } = await leaveWithChanges();
    await screen.unmount();
    database.destroyFile();
    await openApp("/home");
    await goOnline();
    await homeOf("Tisha");
    await waitFor(() => expect(phone.open?.plans.getState().data).not.toBeNull());
  });
});

describe(`logging out on ${Platform.OS}`, () => {
  it("removes everything from the phone", async () => {
    const api = fakeApi(tisha);
    await openApp("/settings");
    await screen.findByText("Save my data");
    await add("Secret plan");
    await press("Log out");
    expect(await screen.findByText("You are logged out.")).toBeTruthy();
    // It was sent before.
    expect(titles(api)).toEqual(["Secret plan"]);
    expect(isFileEmpty()).toBe(true);
    await waitFor(() => expect(api.sent.some(({ route }) => route === "POST /auth/sign-out")).toBe(true));
    await waitFor(() => expect([...safePlace.keys()].filter((name) => name.includes("session"))).toEqual([]));
  });

  it("first says what would be lost, and goes on only after a yes", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await screen.unmount();
    await openApp("/settings");
    await screen.findByText("Save my data");
    await press("Log out");
    expect(await screen.findByText("2 changes are not sent yet. If you log out now, they are lost.")).toBeTruthy();
    await press("Stay");
    expect(phone.open!.plans.unsentCount).toBe(2);

    await press("Log out");
    await screen.findByText("Log out and delete");
    await press("Log out and delete");
    expect(await screen.findByText("You are logged out.")).toBeTruthy();
    expect(isFileEmpty()).toBe(true);
    expect(safePlace.has("session")).toBe(false);
    await screen.unmount();

    // The server did not know it yet. The old key ends the login at the next start with internet, and is gone then.
    api.sent = [];
    await goOnline();
    await openApp("/");
    await waitFor(() => expect(safePlace.has("old-sessions")).toBe(false));
    expect(api.sent.find(({ route }) => route === "POST /auth/sign-out")!.headers.Authorization).toBe("Bearer token-of-this-session");
    expect(titles(api)).toEqual([]);
  });
});

describe(`a login that has ended by itself on ${Platform.OS}`, () => {
  it("hides everything, and sends it when the same person logs in again", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await loginEnds(goOnline, api);
    expect(screen.getByText("2 changes are waiting on this phone. Log in again to send them.")).toBeTruthy();
    expect(screen.queryByText(/Secret plan|Tisha/)).toBeNull();
    // Also not in the file, apart from the two changes.
    expect(wordsInFile()).not.toMatch(/tisha@example.com|Tisha|Health/);
    await screen.unmount();

    await openApp("/login");
    expect(await screen.findByText("2 changes are waiting on this phone. Log in again to send them.")).toBeTruthy();
    await logIn(api, tisha);
    await homeOf("Tisha");
    await allSent();
    expect(titles(api)).toEqual(["Secret plan", "Another one"]);
    expect(phone.countWaitingForLogin()).toBe(0);
  });

  it("asks somebody else before the changes are deleted", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await loginEnds(goOnline, api);
    await logIn(api, rafi);
    expect(await screen.findByText("2 changes are still waiting on this phone for another account. If you go on, they are deleted.")).toBeTruthy();
    expect(api.changes).toEqual([]);
    await press("Log out again");
    await screen.findByText("You are logged out.");
    expect(screen.getByText("2 changes are waiting on this phone. Log in again to send them.")).toBeTruthy();

    await press("Log in");
    await logIn(api, rafi);
    await screen.findByText("Delete them and go on");
    await press("Delete them and go on");
    await homeOf("Rafi");
    await waitFor(() => expect(phone.open!.plans.getState().data).not.toBeNull());
    expect(api.changes).toEqual([]);
    expect(wordsInFile()).not.toMatch(/Secret plan/);
  });

  it("asks before the demo opens", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await loginEnds(goOnline, api);
    await screen.unmount();
    api.routes["POST /demo"] = api.letIn(nadia);
    await openApp("/");
    await press("Try the demo");
    expect(screen.getByText("2 changes are still waiting on this phone for an account. If you open the demo, they are deleted.")).toBeTruthy();
    await press("Go back");
    expect(api.sent.some(({ route }) => route === "POST /demo")).toBe(false);
    await press("Try the demo");
    await press("Delete them and go on");
    await homeOf("Nadia");
    expect(api.changes).toEqual([]);
  });

  it("is the same for a file that came with a backup from another iPhone", async () => {
    const { api, goOnline } = await leaveWithChanges();
    await screen.unmount();
    // The safe place never goes along with a backup.
    safePlace.clear();
    await openApp("/home");
    expect(await screen.findByText("2 changes are waiting on this phone. Log in again to send them.")).toBeTruthy();
    expect(screen.queryByText(/Secret plan|Tisha/)).toBeNull();
    await goOnline();
    await logIn(api, tisha);
    await homeOf("Tisha");
    await allSent();
    expect(titles(api)).toEqual(["Secret plan", "Another one"]);
  });
});

describe(`the end of a demo on ${Platform.OS}`, () => {
  const ending = (milliseconds: number): Profile => ({ ...nadia, demo: { endsAt: new Date(Date.now() + milliseconds).toISOString(), isGuest: false } });
  const over = "Your demo is over and its data is deleted. You can start a new one.";

  it("removes everything also without internet, and while somebody looks at it", async () => {
    const api = fakeApi(ending(3000));
    await openApp("/home");
    await homeOf("Nadia");
    goOffline(api);
    await add("Not sent");
    expect(await screen.findByText(over, {}, { timeout: 5000 })).toBeTruthy();
    expect(isFileEmpty()).toBe(true);
    expect(safePlace.has("session")).toBe(false);
    expect(screen.queryByText(/waiting on this phone/)).toBeNull();
  });

  it("shows nothing of it when the app opens later", async () => {
    const api = fakeApi(ending(60 * 60_000));
    await openApp("/home");
    await homeOf("Nadia");
    goOffline(api);
    await add("Not sent");
    await screen.unmount();
    jest.setSystemTime(Date.now() + 61 * 60_000);
    await openApp("/home");
    expect(await screen.findByText(over)).toBeTruthy();
    expect(isFileEmpty()).toBe(true);
  });

  it("comes at once when a visitor leaves, and asks nothing", async () => {
    const api = fakeApi(nadia);
    await openApp("/home");
    await homeOf("Nadia");
    goOffline(api);
    await add("Not sent");
    await press("Leave the demo");
    expect(await screen.findByText("You have left the demo. Its data is deleted.")).toBeTruthy();
    expect(isFileEmpty()).toBe(true);
  });
});
