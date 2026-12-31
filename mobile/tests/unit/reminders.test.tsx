import { addDays, dayIn, momentOf, type Habit, type Todo } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AppState, Platform } from "react-native";
import { aHabit, aTodo } from "../../../shared/tests/fake-plans.ts";
import { permissions, reminders, taps, type Planned } from "./native-parts.ts";
import { fakeApi, nadia, ok, openApp, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const tomorrow = addDays(dayIn("Asia/Dhaka", new Date()), 1);
const planned = () => [...reminders.planned.values()].map(({ content, trigger }) => ({ title: content.title, at: trigger.timestamp }));
const at = (time: string) => momentOf(tomorrow, time, "Asia/Dhaka").getTime();
const walk = (fields: Partial<Todo> = {}) => aTodo({ title: "Walk", dueDay: tomorrow, dueTime: "18:00", reminderMinutes: 10, ...fields });
const answer = (granted: boolean, canAskAgain: boolean) => ({ granted, canAskAgain, status: granted ? "granted" : "denied" });

async function open(todos: Todo[], path = "/todos", habits: Habit[] = []) {
  const api = fakeApi(tisha);
  api.plans.todos = todos;
  api.plans.habits = habits;
  await openApp(path);
  return api;
}

/** Somebody opens the app again. Everybody who listens for it in this test hears it. */
const { addEventListener: listens } = AppState as unknown as { addEventListener: jest.Mock<object, [string, (state: string) => void]> };
const comeBack = () => act(() => listens.mock.calls.forEach(([, listener]) => listener("active")));

beforeEach(() => {
  listens.mockClear();
  reminders.planned.clear();
  permissions.requestPermissionsAsync.mockClear();
});

describe(`the reminders on ${Platform.OS}`, () => {
  it("are planned by the phone itself, at the right moment and in their channel", async () => {
    await open([walk(), aTodo({ title: "Without a time", dueDay: tomorrow, reminderMinutes: 0 }), aTodo({ title: "No reminder", dueDay: tomorrow })]);
    await waitFor(() => expect(planned()).toEqual([{ title: "Without a time", at: at("09:00") }, { title: "Walk", at: at("17:50") }]));
    const one = [...reminders.planned.values()][1]!;
    expect(one.content.body).toBe("Today at 6:00 pm");
    expect(one.trigger.channelId).toBe(Platform.OS === "android" ? "reminders" : undefined);
  });

  it("go when the to-do is ticked off or deleted, and move with it", async () => {
    const api = await open([walk(), walk({ title: "Read" })]);
    await waitFor(() => expect(planned()).toHaveLength(2));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Walk" }));
    await waitFor(() => expect(planned()).toEqual([{ title: "Read", at: at("17:50") }]));

    // Changed on another device: this phone sees it with the next answer of the API.
    api.plans.todos = [{ ...api.plans.todos[1]!, dueTime: "20:00" }];
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Read" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Read" })).toBeChecked());
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Read" }));
    await waitFor(() => expect(planned()).toEqual([{ title: "Read", at: at("19:50") }]));
  });

  it("are gone after logging out, so the next person does not see them", async () => {
    await open([walk()], "/settings");
    reminders.planned.set("test", { identifier: "test", content: {} } as Planned);
    await waitFor(() => expect(reminders.planned.size).toBe(2));
    await fireEvent.press(screen.getByText("Log out"));
    await waitFor(() => expect([...reminders.planned.keys()]).toEqual(["test"]));
  });

  it("are gone when the session has ended somewhere else, or because the demo day is over", async () => {
    const api = fakeApi(null);
    for (const identifier of ["todo 1|Walk", "habit 2|Read"]) reminders.planned.set(identifier, { identifier, content: {} } as Planned);
    api.routes["GET /session"] = ok({ profile: null });
    await openApp("/home");
    expect(await screen.findByRole("header", { name: "Log in" })).toBeTruthy();
    await waitFor(() => expect(reminders.planned.size).toBe(0));
  });

  it("do not come after the end of a demo, because their to-do is gone then", async () => {
    const api = fakeApi({ ...nadia, demo: { endsAt: new Date(at("18:00")).toISOString() } });
    api.plans.todos = [walk(), walk({ title: "Too late", dueTime: "18:30" })];
    await openApp("/todos");
    await waitFor(() => expect(planned()).toEqual([{ title: "Walk", at: at("17:50") }]));
  });

  it("open their to-do with a tap, only once", async () => {
    const todo = walk();
    await open([todo]);
    await screen.findByRole("header", { name: "To-dos" });
    const request = { identifier: "1", content: { title: "Walk", dataString: JSON.stringify({ todoId: todo.id }) }, trigger: null };
    await act(() => taps.emit("onDidReceiveNotificationResponse", { notification: { request, date: 0 }, actionIdentifier: "" }));
    expect(await screen.findByRole("header", { name: "Walk" })).toBeTruthy();
    expect(screen).toHavePathname(`/todos/${todo.id}`);
    expect(taps.last).toBeNull();
  });

  it("of a habit open the habit", async () => {
    const habit = aHabit({ reminderTime: "20:00" });
    await open([], "/todos", [habit]);
    await waitFor(() => expect([...reminders.planned.values()][0]?.content.data).toEqual({ habitId: habit.id }));
    const request = { identifier: "1", content: { title: habit.name, dataString: JSON.stringify({ habitId: habit.id }) }, trigger: null };
    await act(() => taps.emit("onDidReceiveNotificationResponse", { notification: { request, date: 0 }, actionIdentifier: "" }));
    expect(await screen.findByRole("header", { name: habit.name })).toBeTruthy();
    expect(screen).toHavePathname(`/habits/${habit.id}`);
  });

  it("ask for nothing while there is nothing to remind of", async () => {
    permissions.getPermissionsAsync.mockResolvedValue(answer(false, true));
    await open([aTodo({ title: "Milk", dueDay: tomorrow })]);
    await screen.findByText("Milk");
    expect(permissions.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("ask once, and say in the app that they are off when the answer was no", async () => {
    permissions.getPermissionsAsync.mockResolvedValue(answer(false, true));
    permissions.requestPermissionsAsync.mockResolvedValue(answer(false, true));
    await open([walk()], "/settings");
    await waitFor(() => expect(permissions.requestPermissionsAsync).toHaveBeenCalledTimes(1));
    await comeBack();
    expect(await screen.findByText("Notifications are off for this app, so no reminder can come.")).toBeTruthy();
    expect(permissions.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(planned()).toEqual([]);

    // Switched on in the phone settings.
    permissions.getPermissionsAsync.mockResolvedValue(answer(true, true));
    await comeBack();
    await waitFor(() => expect(planned()).toHaveLength(1));
    expect(screen.queryByText("Open the phone settings")).toBeNull();
  });

  describe("of 20 habits and many to-dos", () => {
    const now = momentOf(tomorrow, "07:00", "Asia/Dhaka");
    const time = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
    // Two habits in each hour from 8 am to 5 pm, and a to-do in each hour from 6 pm to 11 pm of the next ten days.
    const habits = () => Array.from({ length: 20 }, (_, index) => aHabit({ name: `Habit ${index}`, reminderTime: time(8 + Math.floor(index / 2)) }));
    const todos = () =>
      Array.from({ length: 60 }, (_, index) =>
        aTodo({ title: `To-do ${index}`, dueDay: addDays(tomorrow, Math.floor(index / 6)), dueTime: time(18 + (index % 6)), reminderMinutes: 0 }),
      );
    const last = () => Math.max(...planned().map(({ at: moment }) => moment));
    const names = () => planned().map(({ title }) => title);

    beforeEach(() => jest.useFakeTimers({ now, doNotFake: ["setTimeout", "setInterval", "setImmediate", "clearTimeout", "clearInterval", "queueMicrotask", "nextTick"] }));
    afterEach(() => jest.useRealTimers());

    it("are the next 50 of both, and a tick makes room for another one", async () => {
      await open(todos(), "/habits", habits());
      await waitFor(() => expect(reminders.planned.size).toBe(50));
      // 26 of the first day and 24 of the second one: that is about two days ahead.
      expect(names().filter((name) => name.startsWith("Habit"))).toHaveLength(40);
      expect(last()).toBe(momentOf(addDays(tomorrow, 1), "21:00", "Asia/Dhaka").getTime());

      await fireEvent.press(await screen.findByRole("button", { name: "Mark done, Habit 0" }));
      await waitFor(() => expect(names().filter((name) => name === "Habit 0")).toHaveLength(1));
      await waitFor(() => expect(last()).toBe(momentOf(addDays(tomorrow, 1), "22:00", "Asia/Dhaka").getTime()));
      expect(reminders.planned.size).toBe(50);
    });

    it("are filled up again when somebody opens the app", async () => {
        await open(todos(), "/habits", habits());
      await waitFor(() => expect(reminders.planned.size).toBe(50));
      const before = last();

      // The next day. The phone has shown the ones of the first day.
      const later = now.getTime() + 24 * 60 * 60_000;
      jest.setSystemTime(later);
      for (const [identifier, { trigger }] of reminders.planned) if (trigger.timestamp <= later) reminders.planned.delete(identifier);
      expect(reminders.planned.size).toBe(24);
      await comeBack();
      await waitFor(() => expect(reminders.planned.size).toBe(50));
      expect(last()).toBeGreaterThan(before);
    });
  });
});
