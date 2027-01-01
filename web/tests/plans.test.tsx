import { addDays, dayIn, type Project, type Todo } from "@life-pulse/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aGroup, aProject, aStep, aTodo } from "../../shared/tests/fake-plans.ts";
import { errorOf, follow, heading, press, type } from "./helpers.ts";
import { fakeApi, held, nadia, ok, openApp, refused, tisha, type Answer } from "./open-app.tsx";

const today = dayIn("Asia/Dhaka", new Date());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Given {
  todos?: Todo[];
  projects?: Project[];
  profile?: typeof tisha;
  routes?: Record<string, Answer>;
}
async function open(path: string, { todos = [], projects = [], profile = tisha, routes = {} }: Given = {}) {
  const api = fakeApi(profile);
  Object.assign(api.routes, routes);
  api.plans.todos = todos;
  api.plans.projects = projects;
  return { ...(await openApp(path)), api, plans: api.plans };
}
const box = (name: string) => screen.findByRole<HTMLInputElement>("checkbox", { name });
const isTicked = async (name: string) => (await box(name)).checked;
const tick = async (name: string) => fireEvent.click(await box(name));
const part = (name: string) => screen.getByRole("heading", { level: 2, name }).parentElement!;

describe("ticking off to-dos", () => {
  it("shows at once, moves nothing under the finger, and sorts a moment later", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { api } = await open("/todos", { todos: [aTodo({ title: "First", dueDay: today }), aTodo({ title: "Second", dueDay: today })] });
    await tick("First");
    expect(await isTicked("First")).toBe(true);
    expect(within(part("Still to do")).getAllByRole("checkbox")).toHaveLength(2);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(within(part("Still to do")).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(part("Done today")).getByText("First")).toBeTruthy();
    expect(api.sent.map(({ route }) => route)).toEqual([`PUT /todos/${api.plans.todos[0]!.id}/done`]);
  });

  it("keeps every quick tick, also when the answers come late and in another order", async () => {
    const todos = ["One", "Two", "Three"].map((title) => aTodo({ title, dueDay: today }));
    const { api } = await open("/todos", { todos });
    const answers = held();
    for (const { id } of todos) api.routes[`PUT /todos/${id}/done`] = answers.answer;
    for (const { title } of todos) await tick(title);
    // Different to-dos do not wait for each other.
    await waitFor(() => expect(answers.waiting).toHaveLength(3));

    // The third one fails, and the other two are saved.
    answers.waiting[2]!.go(refused(503, "unavailable", "The database is not ready."));
    await waitFor(async () => expect(await isTicked("Three")).toBe(false));
    expect([await isTicked("One"), await isTicked("Two")]).toEqual([true, true]);
    expect((await screen.findByRole("alert")).textContent).toBe("The database is not ready.");
    for (const place of [1, 0]) {
      const todo = { ...todos[place]!, completedAt: new Date().toISOString() };
      api.plans.todos = api.plans.todos.map((one) => (one.id === todo.id ? todo : one));
      answers.waiting[place]!.go(ok(todo));
    }
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([address]) => address === "/api/todos").length).toBeGreaterThan(1));
    expect([await isTicked("One"), await isTicked("Two"), await isTicked("Three")]).toEqual([true, true, false]);
  });

  it("sends the taps on one to-do and its steps in order, and the last one counts", async () => {
    const todo = aTodo({ title: "Call the landlord", dueDay: today, steps: [aStep("Find the receipt"), aStep("Ask about the tap")] });
    const { api } = await open("/todos", { todos: [todo] });
    await tick("Find the receipt");
    await tick("Ask about the tap");
    await tick("Find the receipt");
    await waitFor(() => expect(api.sent).toHaveLength(3));
    expect(api.sent.map(({ body }) => body)).toEqual([{ isDone: true }, { isDone: true }, { isDone: false }]);
    await waitFor(() => expect(api.plans.todos[0]!.steps.map(({ isDone }) => isDone)).toEqual([false, true]));
    expect([await isTicked("Find the receipt"), await isTicked("Ask about the tap")]).toEqual([false, true]);
  });

  it("brings the next one of a to-do that repeats", async () => {
    await open("/todos", { todos: [aTodo({ title: "Morning walk", dueDay: today, repeat: { every: "day", until: null } })] });
    await tick("Morning walk");
    await waitFor(() => expect(part("Tomorrow")).toBeTruthy(), { timeout: 3000 });
    expect(within(part("Tomorrow")).getByText("Every day")).toBeTruthy();
  });

  it("moves the number of a project with the first tap", async () => {
    const trip = aProject();
    await open(`/projects/${trip.id}`, { projects: [trip], todos: [aTodo({ title: "Pack", project: trip }), aTodo({ project: trip })] });
    expect(await screen.findByRole("img", { name: "0 of 2 done" })).toBeTruthy();
    await tick("Pack");
    expect(await screen.findByRole("img", { name: "1 of 2 done" })).toBeTruthy();
  });
});

describe("the form for a to-do", () => {
  it("adds one with everything", async () => {
    const { api, pathNow } = await open("/todos/new", { projects: [aProject()] });
    await heading("New to-do");
    await screen.findByRole("option", { name: "Cox's Bazar trip" });
    type("What do you want to do?", "Call the landlord");
    type("Date", "2027-01-31");
    type("Time", "20:00");
    type("Priority", "high");
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: api.plans.categories[1]!.id } });
    fireEvent.change(screen.getByLabelText("Project"), { target: { value: api.plans.projects[0]!.id } });
    type("Repeat", "month");
    expect(screen.getByText("On the 31st. A shorter month uses its last day.")).toBeTruthy();
    type("Until (you can leave it empty)", "2027-12-31");
    type("Reminder", "60");
    press("Add a step");
    type("Step 1", "Find the receipt");
    fireEvent.keyDown(screen.getByLabelText("Step 1"), { key: "Enter" });
    type("Step 2", "Ask about the tap");
    type("Notes", "About the kitchen");
    press("Add the to-do");
    await heading("To-dos");
    expect(pathNow()).toBe("/todos");
    expect(api.sent).toEqual([
      expect.objectContaining({
        route: "POST /todos",
        body: {
          id: expect.any(String) as string,
          title: "Call the landlord", notes: "About the kitchen", dueDay: "2027-01-31", dueTime: "20:00", priority: "high",
          categoryId: api.plans.categories[1]!.id, projectId: api.plans.projects[0]!.id, assigneeId: null, repeat: { every: "month", until: "2027-12-31" },
          reminderMinutes: 60, steps: [{ title: "Find the receipt" }, { title: "Ask about the tap" }],
        },
      }),
    ]);
    expect(await screen.findByText("Call the landlord")).toBeTruthy();
  });

  it("asks for a title, and shows problems that only the API can find at their input", async () => {
    const { api } = await open("/todos/new");
    await heading("New to-do");
    press("Add the to-do");
    expect(errorOf("What do you want to do?")).toBe("Please write what you want to do.");
    api.routes["POST /todos"] = refused(400, "invalid_input", "Please check the marked fields.", { "repeat.until": "Please choose a later day." });
    type("What do you want to do?", "Walk");
    type("Repeat", "day");
    press("Add the to-do");
    await waitFor(() => expect(errorOf("Until (you can leave it empty)")).toBe("Please choose a later day."));
  });

  it("starts today, and without a date there is nothing to repeat or to remind of", async () => {
    await open("/todos/new");
    await heading("New to-do");
    expect(screen.getByLabelText<HTMLInputElement>("Date").value).toBe(today);
    press("No date");
    expect([screen.queryByLabelText("Time"), screen.queryByLabelText("Repeat"), screen.queryByLabelText("Reminder")]).toEqual([null, null, null]);
    press("Tomorrow");
    expect(screen.getByLabelText<HTMLInputElement>("Date").value).toBe(addDays(today, 1));
  });

  it("sends only what was changed, so nothing of another device is lost", async () => {
    const todo = aTodo({ title: "Walk", dueDay: today, notes: "In the park" });
    const { api } = await open("/todos", { todos: [todo] });
    fireEvent.click(await screen.findByRole("link", { name: /^Walk/ }));
    await heading("Walk");
    type("Notes", "Around the lake");
    press("Save");
    await heading("To-dos");
    expect(api.sent).toEqual([expect.objectContaining({ route: `PATCH /todos/${todo.id}`, body: { notes: "Around the lake" } })]);
  });

  it("saves nothing when nothing was changed", async () => {
    const todo = aTodo({ title: "Walk", dueDay: today, repeat: { every: "month", date: 31, until: null } });
    const { api } = await open(`/todos/${todo.id}`, { todos: [todo] });
    await heading("Walk");
    press("Save");
    await heading("To-dos");
    expect(api.sent).toEqual([]);
  });

  it("deletes only after a question, which says that it will not come again", async () => {
    const todo = aTodo({ title: "Walk", dueDay: today, repeat: { every: "day", until: null } });
    const { plans } = await open(`/todos/${todo.id}`, { todos: [todo] });
    await heading("Walk");
    press("Delete the to-do");
    expect(screen.getByText(/It will not come again/)).toBeTruthy();
    expect(plans.todos).toHaveLength(1);
    press("Delete");
    await heading("To-dos");
    expect(await screen.findByText("Nothing to do")).toBeTruthy();
    expect(plans.todos).toEqual([]);
  });

  it("goes back to the page where the to-do was opened", async () => {
    const trip = aProject();
    const { pathNow } = await open(`/projects/${trip.id}`, { projects: [trip], todos: [aTodo({ title: "Pack", project: trip })] });
    fireEvent.click(await screen.findByRole("link", { name: "Pack" }));
    await heading("Pack");
    follow("Project");
    await heading("Cox's Bazar trip");
    expect(pathNow()).toBe(`/projects/${trip.id}`);
  });

  it("says so when the to-do is not here any more", async () => {
    await open("/todos/1", { routes: { "GET /todos/1": refused(404, "not_found", "This to-do is not here any more.") } });
    expect(await screen.findByText("This to-do is not here any more.")).toBeTruthy();
  });
});

describe("projects", () => {
  it("are added, and get to-dos", async () => {
    const { plans } = await open("/projects");
    expect(await screen.findByText("No projects yet")).toBeTruthy();
    follow("Add a project");
    await heading("New project");
    press("Add the project");
    expect(errorOf("Name")).toBe("Please write a name.");
    type("Name", "Move");
    type("Deadline (you can leave it empty)", addDays(today, 2));
    press("Add the project");
    await heading("Move");
    expect(screen.getByText("2 days left")).toBeTruthy();
    expect(screen.getByText("Only you can see this project.")).toBeTruthy();
    follow("Add a to-do");
    await screen.findByRole("option", { name: "Move" });
    expect(screen.getByLabelText<HTMLSelectElement>("Project").value).toBe(plans.projects[0]!.id);
    type("What do you want to do?", "Pack the books");
    press("Add the to-do");
    await heading("Move");
    expect(screen.getByText("Pack the books")).toBeTruthy();
  });

  it.each([
    ["stay, when nobody chooses anything else", null, ["Pack"]],
    ["go too, when somebody chooses that", "Delete 1 to-do too", []],
  ])("are deleted, and their to-dos %s", async (_name, choice, left) => {
    const trip = aProject();
    const { plans } = await open(`/projects/${trip.id}/edit`, { projects: [trip], todos: [aTodo({ title: "Pack", project: trip })] });
    await heading("Edit project");
    press("Delete the project");
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Keep 1 to-do" }).checked).toBe(true);
    if (choice) fireEvent.click(screen.getByRole("radio", { name: choice }));
    press("Delete the project");
    await heading("Projects");
    expect(plans.projects).toEqual([]);
    expect(plans.todos.map(({ title }) => title)).toEqual(left);
  });

  it("send only what was changed, so nothing from another device is taken back", async () => {
    const trip = aProject();
    const { api } = await open(`/projects/${trip.id}/edit`, { projects: [trip] });
    await heading("Edit project");
    type("Deadline (you can leave it empty)", "2027-03-01");
    press("Save");
    await heading("Cox's Bazar trip");
    expect(api.sent.filter(({ route }) => route.startsWith("PATCH")).map(({ body }) => body)).toEqual([{ deadline: "2027-03-01" }]);
  });

  it("are finished and opened again", async () => {
    const trip = aProject();
    await open(`/projects/${trip.id}`, { projects: [trip] });
    await heading("Cox's Bazar trip");
    press("Finish the project");
    expect(await screen.findByText("Finished")).toBeTruthy();
    press("Open it again");
    expect(await screen.findByRole("button", { name: "Finish the project" })).toBeTruthy();
  });
});

describe("the calendar", () => {
  it("shows the days with something, and what is on the chosen one", async () => {
    const todos = [
      aTodo({ title: "Football", dueDay: "2027-01-13", dueTime: "17:30" }),
      aTodo({ title: "Rent", dueDay: "2026-10-31", repeat: { every: "month", date: 31, until: null } }),
    ];
    await open("/calendar?day=2027-01-13", { todos, projects: [aProject({ deadline: "2027-01-13" })] });
    await heading("January 2027");
    const day = await screen.findByRole("button", { name: /^Wednesday, 13 January.*, 2 things$/ });
    expect(day.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: /^5:30 pm ?Football$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Deadline ?Cox's Bazar trip$/ })).toBeTruthy();

    press("Next month");
    await heading("February 2027");
    // The rent of the 31st is on the last day of February.
    fireEvent.click(await screen.findByRole("button", { name: /^Sunday, 28 February.*, 1 thing$/ }));
    expect(await screen.findByRole("link", { name: /^Any time ?Rent$/ })).toBeTruthy();
    follow("Add a to-do on this day");
    await heading("New to-do");
    expect(screen.getByLabelText<HTMLInputElement>("Date").value).toBe("2027-02-28");
  });
});

describe("the search", () => {
  it("finds to-dos and projects while somebody types", async () => {
    await open("/todos", { todos: [aTodo({ title: "Pack for the trip" }), aTodo({ title: "Walk" })], projects: [aProject()] });
    fireEvent.click((await screen.findAllByRole("link", { name: "Search" }))[0]!);
    await heading("Search");
    // So somebody can type at once.
    expect(document.activeElement).toBe(screen.getByLabelText("What are you looking for?"));
    type("What are you looking for?", "trip");
    expect(await screen.findByRole("link", { name: "Pack for the trip" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cox's Bazar trip" })).toBeTruthy();
    expect(screen.queryByText("Walk")).toBeNull();
    type("What are you looking for?", "xyz");
    expect(await screen.findByText("Nothing found")).toBeTruthy();
  });

  it("finds a group by its name, and opens its chat", async () => {
    const { plans } = await open("/search");
    plans.groups = [aGroup()];
    await heading("Search");
    type("What are you looking for?", "week");
    const link = await screen.findByRole("link", { name: /^Weekend Team/ });
    expect(link.getAttribute("href")).toBe(`/groups/${plans.groups[0]!.group.id}/chat`);
  });
});

describe("the settings for plans", () => {
  it("add, rename and delete categories", async () => {
    const { api } = await open("/settings/categories");
    await screen.findByText("Study");
    type("New category for to-dos", "Garden");
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]!);
    expect(await screen.findByText("Garden")).toBeTruthy();
    press("Rename Garden");
    type("New name for Garden", "Plants");
    press("Save");
    expect(await screen.findByText("Plants")).toBeTruthy();
    press("Delete Plants");
    await waitFor(() => expect(screen.queryByText("Plants")).toBeNull());
    api.routes["POST /categories"] = refused(400, "invalid_input", "x", { name: "You have a category with this name already." });
    type("New category for to-dos", "home");
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]!);
    await waitFor(() => expect(errorOf("New category for to-dos")).toBe("You have a category with this name already."));
  });

  it("say how many samples go and how many of them were changed, before anything is removed", async () => {
    const todos = [aTodo({ isSample: true }), aTodo({ isSample: true }), aTodo({ title: "My own" })];
    const { plans } = await open("/settings", { todos, projects: [aProject({ isSample: true })] });
    plans.changedSamples = 2;
    expect(await screen.findByText("You have 2 to-dos and 1 project as examples. Your own things stay when you remove them.")).toBeTruthy();
    press("Remove the sample data");
    expect(screen.getByText("You have changed or ticked off 2 of them. These are deleted too.")).toBeTruthy();
    press("Go back");
    expect(plans.todos).toHaveLength(3);
    press("Remove the sample data");
    press("Remove 3 samples");
    expect(await screen.findByText("All samples are removed.")).toBeTruthy();
    expect(plans.todos.map(({ title }) => title)).toEqual(["My own"]);

    press("Add sample data");
    expect(await screen.findByText("The samples are here. Have a look around.")).toBeTruthy();
  });

  it("offer the samples of a part that has none, to somebody who was here before it was built", async () => {
    const { plans } = await open("/settings", { todos: [aTodo({ isSample: true })] });
    expect(await screen.findByText("There are also examples for habits, money and groups.")).toBeTruthy();
    press("Add the missing samples");
    expect(await screen.findByText("You have 1 to-do, 1 habit, 1 money entry and 1 group as examples. Your own things stay when you remove them.")).toBeTruthy();
    expect(screen.queryByText(/There are also examples/)).toBeNull();
    expect([plans.todos.length, plans.habits.length, plans.entries.length]).toEqual([1, 1, 1]);
  });

  it("mark samples in a real account, and not in the demo", async () => {
    const todos = [aTodo({ title: "Football", isSample: true, dueDay: today })];
    await open("/todos", { todos });
    expect(await screen.findByText("Sample")).toBeTruthy();
    await open("/todos", { todos, profile: nadia });
    await box("Football");
    expect(screen.queryByText("Sample")).toBeNull();
  });
});
