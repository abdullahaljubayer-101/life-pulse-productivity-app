import { addDays, dayIn, longDayText, type Profile, type Project, type Todo } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { aProject, aStep, aTodo } from "../../../shared/tests/fake-plans.ts";
import { fakeApi, held, nadia, ok, openApp, refused, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const today = dayIn("Asia/Dhaka", new Date());
const soon = addDays(today, 2);

interface Start {
  todos?: Todo[];
  projects?: Project[];
  profile?: Profile;
}
async function open(path: string, { todos = [], projects = [], profile = tisha }: Start = {}) {
  const api = fakeApi(profile);
  api.plans.todos = todos;
  api.plans.projects = projects;
  await openApp(path);
  return api;
}
const heading = (name: string) => screen.findByRole("header", { name });
const box = (name: string) => screen.findByRole("checkbox", { name });
const isTicked = async (name: string) => ((await box(name)).props as { accessibilityState: { checked: boolean } }).accessibilityState.checked;
/** The next tap comes after the page has shown this one, like with a real finger. */
const tick = async (name: string) => {
  const wanted = !(await isTicked(name));
  await fireEvent.press(await box(name));
  await waitFor(() => expect(screen.getByRole("checkbox", { name }).props).toMatchObject({ accessibilityState: { checked: wanted } }));
};
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
const follow = (name: string | RegExp) => fireEvent.press(screen.getByRole("link", { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
/** Opens a field and chooses one of its answers. */
const pick = async (field: string, choice: string) => {
  await press(new RegExp(`^${field}, `));
  await fireEvent.press(screen.getByRole("radio", { name: choice }));
};
/** All texts of the page from the top to the bottom. */
const texts = () => screen.getAllByText(/./).map(({ props }) => [props.children].flat().join(""));

describe(`ticking off to-dos on ${Platform.OS}`, () => {
  it("shows at once, moves nothing under the finger, and sorts a moment later", async () => {
    const todos = [aTodo({ title: "First", dueDay: today }), aTodo({ title: "Second", dueDay: today })];
    const api = await open("/todos", { todos });
    await tick("First");
    expect(await isTicked("First")).toBe(true);
    expect(screen.queryByText("Done today")).toBeNull();
    expect(texts().indexOf("First")).toBeLessThan(texts().indexOf("Second"));
    expect(await screen.findByText("Done today", {}, { timeout: 3000 })).toBeTruthy();
    expect(texts().indexOf("First")).toBeGreaterThan(texts().indexOf("Done today"));
    expect(api.sent.filter(({ route }) => !route.startsWith("GET")).map(({ route }) => route)).toEqual([`PUT /todos/${todos[0]!.id}/done`]);
  });

  it("keeps every quick tick, also when the answers come late and in another order", async () => {
    const todos = ["One", "Two", "Three"].map((title) => aTodo({ title, dueDay: today }));
    const api = await open("/todos", { todos });
    const answers = held();
    for (const { id } of todos) api.routes[`PUT /todos/${id}/done`] = answers.answer;
    for (const { title } of todos) await tick(title);
    // Different to-dos do not wait for each other.
    await waitFor(() => expect(answers.waiting).toHaveLength(3));

    // The third one fails, and the other two are saved.
    await act(() => answers.waiting[2]!.go(refused(503, "unavailable", "The database is not ready.")));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Three" })).not.toBeChecked());
    expect([await isTicked("One"), await isTicked("Two")]).toEqual([true, true]);
    expect(await screen.findByText("The database is not ready.")).toBeTruthy();
    const reads = () => api.sent.filter(({ route }) => route === "GET /todos").length;
    const before = reads();
    for (const place of [1, 0]) {
      const todo = { ...todos[place]!, completedAt: new Date().toISOString() };
      api.plans.todos = api.plans.todos.map((one) => (one.id === todo.id ? todo : one));
      await act(() => answers.waiting[place]!.go(ok(todo)));
    }
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    expect([await isTicked("One"), await isTicked("Two"), await isTicked("Three")]).toEqual([true, true, false]);
  });

  it("sends the taps on the steps in order, and the last one counts", async () => {
    const todo = aTodo({ title: "Call the landlord", dueDay: today, steps: [aStep("Find the receipt"), aStep("Ask about the tap")] });
    const api = await open("/todos", { todos: [todo] });
    await tick("Find the receipt");
    await tick("Ask about the tap");
    await tick("Find the receipt");
    const changes = () => api.sent.filter(({ route }) => route.startsWith("PATCH")).map(({ body }) => body);
    await waitFor(() => expect(changes()).toEqual([{ isDone: true }, { isDone: true }, { isDone: false }]));
    expect([await isTicked("Find the receipt"), await isTicked("Ask about the tap")]).toEqual([false, true]);
  });

  it("brings the next one of a to-do that repeats", async () => {
    await open("/todos", { todos: [aTodo({ title: "Morning walk", dueDay: today, repeat: { every: "day", until: null } })] });
    await tick("Morning walk");
    expect(await screen.findByText("Tomorrow", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getAllByRole("checkbox", { name: "Morning walk" })).toHaveLength(2);
  });

  it("moves the number of a project with the first tap", async () => {
    const trip = aProject();
    await open(`/projects/${trip.id}`, { projects: [trip], todos: [aTodo({ title: "Pack", project: trip }), aTodo({ project: trip })] });
    expect(await screen.findByText("0/2")).toBeTruthy();
    await tick("Pack");
    expect(await screen.findByText("1/2")).toBeTruthy();
  });
});

describe(`the form for a to-do on ${Platform.OS}`, () => {
  it("adds one with everything", async () => {
    const api = await open("/todos/new?day=2027-01-31", { projects: [aProject()] });
    await heading("New to-do");
    await type("What do you want to do?", "Call the landlord");
    await press("Time, Any time");
    for (const choice of ["pm", "8 pm"]) await fireEvent.press(screen.getByRole("radio", { name: choice }));
    await press("Use this time");
    await fireEvent.press(screen.getByRole("radio", { name: "High" }));
    await pick("Category", "Home");
    await pick("Project", "Cox's Bazar trip");
    await pick("Repeat", "Every month");
    expect(screen.getByText("On the 31st. A shorter month uses its last day.")).toBeTruthy();
    await pick("Reminder", "1 hour before");
    await press("Add a step");
    await type("Step 1", "Find the receipt");
    await fireEvent(screen.getByLabelText("Step 1"), "submitEditing");
    await type("Step 2", "Ask about the tap");
    await type("Notes", "About the kitchen");
    await press("Add the to-do");
    await heading("To-dos");
    expect(api.sent.find(({ route }) => route === "POST /todos")?.body).toEqual({
      id: expect.any(String) as string,
      title: "Call the landlord", notes: "About the kitchen", dueDay: "2027-01-31", dueTime: "20:00", priority: "high",
      categoryId: api.plans.categories[1]!.id, projectId: api.plans.projects[0]!.id, repeat: { every: "month", until: null },
      reminderMinutes: 60, steps: [{ title: "Find the receipt" }, { title: "Ask about the tap" }],
    });
    expect(await screen.findByText("Call the landlord")).toBeTruthy();
  });

  it("shows the list after adding, also when somebody came from the button in the middle", async () => {
    await open("/home");
    await fireEvent.press((await screen.findAllByLabelText("Add")).at(-1)!);
    await follow("To-do");
    await heading("New to-do");
    await type("What do you want to do?", "Drink water");
    await press("Add the to-do");
    await heading("To-dos");
    expect(await screen.findByText("Drink water")).toBeTruthy();
    expect(screen).toHavePathname("/todos");
  });

  it("asks for a title, and shows problems that only the API can find at their input", async () => {
    const api = await open("/todos/new");
    await heading("New to-do");
    await press("Add the to-do");
    expect(await screen.findByText("Please write what you want to do.")).toBeTruthy();
    api.routes["POST /todos"] = refused(400, "invalid_input", "Please check the marked fields.", { "repeat.until": "Please choose a later day." });
    await type("What do you want to do?", "Walk");
    await pick("Repeat", "Every day");
    await press("Add the to-do");
    expect(await screen.findByText("Please choose a later day.")).toBeTruthy();
  });

  it("starts today, and chooses another day in a month or with one tap", async () => {
    await open("/todos/new");
    await heading("New to-do");
    await press(`Date, ${longDayText(today, today)}`);
    await press("No date");
    expect(screen.queryByRole("button", { name: /^Time, / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Repeat, / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Reminder, / })).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Tomorrow" }));
    expect(screen.getByRole("button", { name: `Date, ${longDayText(addDays(today, 1), today)}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Repeat, / })).toBeTruthy();
  });

  it("sends only what was changed, and nothing when nothing was changed", async () => {
    const todo = aTodo({ title: "Walk", dueDay: today, notes: "In the park", repeat: { every: "month", date: 31, until: null } });
    const api = await open("/todos", { todos: [todo] });
    const changes = () => api.sent.filter(({ route }) => !route.startsWith("GET"));
    await fireEvent.press(await screen.findByRole("link", { name: /^Walk/ }));
    await heading("Walk");
    await press("Save");
    await heading("To-dos");
    expect(changes()).toEqual([]);
    await follow(/^Walk/);
    await heading("Walk");
    await type("Notes", "Around the lake");
    await press("Save");
    await heading("To-dos");
    expect(changes()).toEqual([expect.objectContaining({ route: `PATCH /todos/${todo.id}`, body: { notes: "Around the lake" } })]);
  });

  it("deletes only after a question, which says that it will not come again", async () => {
    const todo = aTodo({ title: "Walk", dueDay: today, repeat: { every: "day", until: null } });
    const { plans } = await open(`/todos/${todo.id}`, { todos: [todo] });
    await heading("Walk");
    await press("Delete the to-do");
    expect(screen.getByText(/It will not come again/)).toBeTruthy();
    expect(plans.todos).toHaveLength(1);
    await press("Delete");
    await heading("To-dos");
    expect(await screen.findByText("Nothing to do")).toBeTruthy();
    expect(plans.todos).toEqual([]);
  });

  it("says so when the to-do is not here any more", async () => {
    const api = fakeApi(tisha);
    api.routes["GET /todos/1"] = refused(404, "not_found", "This to-do is not here any more.");
    await openApp("/todos/1");
    expect(await screen.findByText("This to-do is not here any more.")).toBeTruthy();
  });
});

describe(`projects on ${Platform.OS}`, () => {
  it("are added, and get to-dos", async () => {
    const { plans } = await open("/projects");
    expect(await screen.findByText("No projects yet")).toBeTruthy();
    await follow("Add a project");
    await heading("New project");
    await press("Add the project");
    expect(await screen.findByText("Please write a name.")).toBeTruthy();
    await type("Name", "Move");
    await press("Add the project");
    await heading("Move");
    expect(screen.getByText("Only you can see this project.")).toBeTruthy();
    await follow("Add a to-do");
    await heading("New to-do");
    expect(await screen.findByRole("button", { name: "Project, Move" })).toBeTruthy();
    await type("What do you want to do?", "Pack the books");
    await press("Add the to-do");
    await heading("Move");
    // At once, and not only after the list has been quiet for a moment.
    expect(await screen.findByText("Pack the books")).toBeTruthy();
    expect(plans.todos[0]!.project?.name).toBe("Move");
  });

  it.each([
    ["stay, when nobody chooses anything else", null, ["Pack"]],
    ["go too, when somebody chooses that", "Delete 1 to-do too", []],
  ])("are deleted, and their to-dos %s", async (_name, choice, left) => {
    const trip = aProject();
    const { plans } = await open(`/projects/${trip.id}/edit`, { projects: [trip], todos: [aTodo({ title: "Pack", project: trip })] });
    await heading("Edit project");
    await press("Delete the project");
    expect(screen.getByRole("radio", { name: "Keep 1 to-do" })).toBeChecked();
    if (choice) await fireEvent.press(screen.getByRole("radio", { name: choice }));
    await press("Delete the project");
    await heading("Projects");
    expect(plans.projects).toEqual([]);
    expect(plans.todos.map(({ title }) => title)).toEqual(left);
  });

  it("are finished and opened again", async () => {
    const trip = aProject({ deadline: soon });
    await open(`/projects/${trip.id}`, { projects: [trip] });
    await heading("Cox's Bazar trip");
    expect(screen.getByText(/2 days left/)).toBeTruthy();
    await press("Finish the project");
    expect(await screen.findByText("Finished")).toBeTruthy();
    await press("Open it again");
    expect(await screen.findByRole("button", { name: "Finish the project" })).toBeTruthy();
  });
});

describe(`the calendar and the search on ${Platform.OS}`, () => {
  it("show what is on a day, and add something to it", async () => {
    // A monthly to-do of the 31st, so it is on the last day of every month.
    const rent = aTodo({ title: "Rent", dueDay: "2026-10-31", repeat: { every: "month", date: 31, until: null } });
    await open("/calendar", { todos: [rent, aTodo({ title: "Football", dueDay: today, dueTime: "17:30" })], projects: [aProject({ deadline: today })] });
    expect(await screen.findByRole("link", { name: "5:30 pm, Football" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Deadline, Cox's Bazar trip" })).toBeTruthy();
    await press("Next month");
    const days = await screen.findAllByRole("button", { name: /, 1 thing$/ });
    await fireEvent.press(days.at(-1)!);
    expect(await screen.findByRole("link", { name: "Any time, Rent" })).toBeTruthy();
    await press("Go to today");
    expect(await screen.findByRole("link", { name: "5:30 pm, Football" })).toBeTruthy();
    await follow("Add a to-do on this day");
    await heading("New to-do");
    expect(screen.getByRole("button", { name: `Date, ${longDayText(today, today)}` })).toBeTruthy();
  });

  it("find to-dos and projects while somebody types", async () => {
    await open("/todos", { todos: [aTodo({ title: "Pack for the trip" }), aTodo({ title: "Walk" })], projects: [aProject()] });
    await fireEvent.press((await screen.findAllByLabelText("Search"))[0]!);
    await heading("Search");
    await type("What are you looking for?", "trip");
    expect(await screen.findByRole("link", { name: "Cox's Bazar trip" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Pack for the trip" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Walk" })).toBeNull();
    await type("What are you looking for?", "xyz");
    expect(await screen.findByText("Nothing found")).toBeTruthy();
  });
});

describe(`the settings for plans on ${Platform.OS}`, () => {
  it("add, rename and delete categories", async () => {
    const api = await open("/settings/categories");
    await screen.findByText("Study");
    await type("New category for to-dos", "Garden");
    await press("Add a category for to-dos");
    expect(await screen.findByText("Garden")).toBeTruthy();
    await press("Rename Garden");
    await type("New name for Garden", "Plants");
    await press("Save");
    expect(await screen.findByText("Plants")).toBeTruthy();
    await press("Delete Plants");
    await waitFor(() => expect(screen.queryByText("Plants")).toBeNull());
    api.routes["POST /categories"] = refused(400, "invalid_input", "x", { name: "You have a category with this name already." });
    await type("New category for to-dos", "home");
    await press("Add a category for to-dos");
    expect(await screen.findByText("You have a category with this name already.")).toBeTruthy();
  });

  it("say how many samples go and how many of them were changed, before anything is removed", async () => {
    const todos = [aTodo({ isSample: true }), aTodo({ isSample: true }), aTodo({ title: "My own" })];
    const api = fakeApi(tisha);
    Object.assign(api.plans, { todos, projects: [aProject({ isSample: true })], changedSamples: 2 });
    await openApp("/settings");
    expect(await screen.findByText("You have 2 to-dos and 1 project as examples. Your own things stay when you remove them.")).toBeTruthy();
    await press("Remove the sample data");
    expect(screen.getByText("You have changed or ticked off 2 of them. These are deleted too.")).toBeTruthy();
    await press("Go back");
    expect(api.plans.todos).toHaveLength(3);
    await press("Remove the sample data");
    await press("Remove 3 samples");
    expect(await screen.findByText("All samples are removed.")).toBeTruthy();
    expect(api.plans.todos.map(({ title }) => title)).toEqual(["My own"]);
    await press("Add sample data");
    expect(await screen.findByText("The samples are here. Have a look around.")).toBeTruthy();
  });

  it("offer the samples of a part that has none, to somebody who was here before it was built", async () => {
    const { plans } = await open("/settings", { todos: [aTodo({ isSample: true })] });
    expect(await screen.findByText("There are also examples for habits and money.")).toBeTruthy();
    await press("Add the missing samples");
    expect(await screen.findByText("You have 1 to-do, 1 habit and 1 money entry as examples. Your own things stay when you remove them.")).toBeTruthy();
    expect([plans.todos.length, plans.habits.length, plans.entries.length]).toEqual([1, 1, 1]);
  });

  it("mark samples in a real account, and not in the demo", async () => {
    const todos = [aTodo({ title: "Football", isSample: true, dueDay: today })];
    await open("/todos", { todos });
    expect(await screen.findByText("Sample")).toBeTruthy();
    await screen.unmount();
    await open("/todos", { todos, profile: nadia });
    await box("Football");
    expect(screen.queryByText("Sample")).toBeNull();
  });
});
