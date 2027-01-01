import { dayIn, monthNameText, monthOf, type SyncQuestion } from "@life-pulse/shared";
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { allSent, fakeApi, openApp, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const today = dayIn("Asia/Dhaka", new Date());
const month = monthOf(today);
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const press = async (name: string) => fireEvent.press(await screen.findByRole("button", { name }));

/** The forms that add something: what to write, the button, the page afterwards, and where the new things are. */
const forms = [
  { path: "/todos", label: "What do you want to do?", button: "Add the to-do", after: "To-dos", list: "todos" },
  { path: "/money", label: "Amount (৳)", button: "Add it", after: monthNameText(month, today), list: "entries" },
  { path: "/habits", label: "What do you want to do every day?", button: "Add the habit", after: "Habits", list: "habits" },
  { path: "/projects", label: "Name", button: "Add the project", after: "250", list: "projects" },
] as const;

it.each(forms)(`on ${Platform.OS}, the form for $path saves one thing, also when the first answer of the API gets lost`, async (form) => {
  const api = fakeApi(tisha);
  const sync = api.routes["POST /sync"]!;
  await openApp(`${form.path}/new`);
  await screen.findByRole("button", { name: form.button });
  await allSent();
  // The API saves it, but its answer never arrives.
  api.routes["POST /sync"] = async (question) => {
    await sync(question);
    if ((question as SyncQuestion).changes.length > 0) api.routes["POST /sync"] = sync;
    throw new TypeError("Network request failed");
  };
  await type(form.label, "250");
  await press(form.button);
  expect(await screen.findByRole("header", { name: form.after })).toBeTruthy();
  await allSent();
  expect(api.plans[form.list]).toHaveLength(1);
  const [first, second, ...others] = api.changes;
  expect(second).toEqual(first);
  expect(others).toEqual([]);
});
