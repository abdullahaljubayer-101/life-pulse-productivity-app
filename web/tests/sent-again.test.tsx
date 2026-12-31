import { dayIn, monthNameText, monthOf } from "@life-pulse/shared";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { heading, press, type } from "./helpers.ts";
import { fakeApi, openApp, tisha } from "./open-app.tsx";

const today = dayIn("Asia/Dhaka", new Date());
const month = monthOf(today);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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
    throw new TypeError("Failed to fetch");
  };
}
const idsOf = (api: ReturnType<typeof fakeApi>) => api.sent.map(({ body }) => (body as { id?: string }).id);

it.each(forms)("the form for $path saves one thing when the answer got lost and the person tries again", async (form) => {
  const api = fakeApi(tisha);
  loseAnswer(api, `POST ${"route" in form ? form.route : form.path}`);
  await openApp(`${form.path}/new`);
  await screen.findByRole("button", { name: form.button });
  type(form.label, "250");
  press(form.button);
  expect((await screen.findByRole("alert")).textContent).toMatch(/^The server cannot be reached/);
  expect(api.plans[form.list]).toHaveLength(1);

  press(form.button);
  await heading(form.after);
  expect(api.plans[form.list]).toHaveLength(1);
  const [first, second] = idsOf(api);
  expect(first).toBeTruthy();
  expect(second).toBe(first);
});

it("the next category gets an id of its own", async () => {
  const api = fakeApi(tisha);
  const before = api.plans.categories.length;
  loseAnswer(api, "POST /categories");
  await openApp("/settings/categories");
  await screen.findByLabelText("New category for to-dos");
  const add = (name: string) => {
    type("New category for to-dos", name);
    screen.getAllByRole("button", { name: "Add" })[0]!.click();
  };
  add("Garden");
  expect((await screen.findByRole("alert")).textContent).toMatch(/^The server cannot be reached/);
  add("Garden");
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("New category for to-dos").value).toBe(""));
  add("Plants");
  await waitFor(() => expect(api.plans.categories.slice(before).map(({ name }) => name)).toEqual(["Garden", "Plants"]));
  const [first, second, third] = idsOf(api);
  expect(second).toBe(first);
  expect(third).not.toBe(first);
});
