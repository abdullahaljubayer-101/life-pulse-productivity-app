import { dayIn, monthNameText, monthOf } from "@life-pulse/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { fakeApi, openApp, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const today = dayIn("Asia/Dhaka", new Date());
const month = monthOf(today);
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const press = async (name: string) => fireEvent.press(await screen.findByRole("button", { name }));

/** The forms that add something: what to write, the button, the page afterwards, and where the new things are. */
const forms = [
  { path: "/todos", label: "What do you want to do?", button: "Add the to-do", after: "To-dos", list: "todos" },
  { path: "/money", route: "/money/entries", label: "Amount (৳)", button: "Add it", after: monthNameText(month, today), list: "entries" },
  { path: "/habits", label: "What do you want to do every day?", button: "Add the habit", after: "Habits", list: "habits" },
  { path: "/projects", label: "Name", button: "Add the project", after: "250", list: "projects" },
] as const;

/** The API saves it, but its answer never arrives. */
function loseAnswer(api: ReturnType<typeof fakeApi>, route: string) {
  api.routes[route] = (body) => {
    api.plans.answer(route, body as Record<string, unknown>);
    delete api.routes[route];
    return Promise.reject(new TypeError("Network request failed"));
  };
}
const idsOf = (api: ReturnType<typeof fakeApi>, route: string) =>
  api.sent.filter((one) => one.route === route).map(({ body }) => (body as { id?: string }).id);

it.each(forms)(`on ${Platform.OS}, the form for $path saves one thing when the answer got lost and the person tries again`, async (form) => {
  const api = fakeApi(tisha);
  const route = `POST ${"route" in form ? form.route : form.path}`;
  loseAnswer(api, route);
  await openApp(`${form.path}/new`);
  await screen.findByRole("button", { name: form.button });
  await type(form.label, "250");
  await press(form.button);
  expect(await screen.findByText(/^The server cannot be reached/)).toBeTruthy();
  expect(api.plans[form.list]).toHaveLength(1);

  await press(form.button);
  expect(await screen.findByRole("header", { name: form.after })).toBeTruthy();
  expect(api.plans[form.list]).toHaveLength(1);
  const [first, second] = idsOf(api, route);
  expect(first).toBeTruthy();
  expect(second).toBe(first);
});

it(`on ${Platform.OS}, the next category gets an id of its own`, async () => {
  const api = fakeApi(tisha);
  const before = api.plans.categories.length;
  loseAnswer(api, "POST /categories");
  await openApp("/settings/categories");
  await screen.findByLabelText("New category for to-dos");
  const add = async (name: string) => {
    await type("New category for to-dos", name);
    await press("Add a category for to-dos");
  };
  await add("Garden");
  expect(await screen.findByText(/^The server cannot be reached/)).toBeTruthy();
  await add("Garden");
  await waitFor(() => expect(screen.getByLabelText("New category for to-dos").props.value).toBe(""));
  await add("Plants");
  await waitFor(() => expect(api.plans.categories.slice(before).map(({ name }) => name)).toEqual(["Garden", "Plants"]));
  const [first, second, third] = idsOf(api, "POST /categories");
  expect(second).toBe(first);
  expect(third).not.toBe(first);
});
