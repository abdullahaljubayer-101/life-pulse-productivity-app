import {
  firstCategories, nextAfterFinishing, ruleFrom, type Category, type CategoryKind, type Entry, type Habit, type MoneyCategory, type Project,
  type RepeatChoice, type Step, type Todo,
} from "../src/index.ts";

// To-dos, projects and categories as the API answers them, for the tests of both apps. The real rules are tested in the API.

let lastId = 0;
const newId = () => `00000000-0000-4000-8000-${String(++lastId).padStart(12, "0")}`;

export const aTodo = (fields: Partial<Todo> = {}): Todo => ({
  id: newId(),
  title: "Buy milk",
  notes: "",
  dueDay: null,
  dueTime: null,
  priority: "normal",
  category: null,
  project: null,
  repeat: null,
  reminderMinutes: null,
  steps: [],
  completedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  isSample: false,
  ...fields,
});
export const aStep = (title: string, isDone = false): Step => ({ id: newId(), title, isDone });
export const aProject = (fields: Partial<Project> = {}): Project => ({
  id: newId(),
  name: "Cox's Bazar trip",
  deadline: null,
  finishedAt: null,
  todoCount: 0,
  doneCount: 0,
  createdAt: "2026-12-01T00:00:00.000Z",
  isSample: false,
  ...fields,
});
/** `days` are the ones with something on them. */
export const aHabit = (fields: Partial<Omit<Habit, "days">> & { days?: Partial<Habit["days"][number]>[] } = {}): Habit => {
  const { goal = 1, days = [] } = fields;
  return {
    id: newId(),
    name: "Read 20 minutes",
    unit: "",
    reminderTime: null,
    stoppedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    isSample: false,
    streakBefore: 0,
    longestStreak: 0,
    ...fields,
    goal,
    days: days.map((one) => ({ day: "2026-12-31", count: goal, goal, isEarlier: false, ...one })),
  };
};
export const anEntry = (fields: Partial<Entry> = {}): Entry => ({
  id: newId(),
  kind: "spending",
  amount: 18_000,
  currency: "BDT",
  note: "",
  category: null,
  day: "2026-12-31",
  time: null,
  createdAt: "2026-12-31T06:00:00.000Z",
  isSample: false,
  ...fields,
});

type Input = Record<string, unknown>;

export function fakePlans() {
  const plans = {
    todos: [] as Todo[],
    projects: [] as Project[],
    categories: ["Health", "Home", "Study", "Work"].map((name): Category => ({ id: newId(), name })),
    moneyCategories: (["spending", "income"] as const).flatMap((kind) =>
      firstCategories[kind].map((name): MoneyCategory => ({ id: newId(), name, kind })),
    ),
    /** How many samples the API says were changed. */
    changedSamples: 0,
    answer,
  };

  const counted = (project: Project): Project => {
    const todos = plans.todos.filter((todo) => todo.project?.id === project.id);
    return { ...project, todoCount: todos.length, doneCount: todos.filter(({ completedAt }) => completedAt).length };
  };
  const samples = () => ({
    todos: plans.todos.filter(({ isSample }) => isSample).length,
    projects: plans.projects.filter(({ isSample }) => isSample).length,
    changed: plans.changedSamples,
  });
  const changeTodo = (id: string, change: (todo: Todo) => Todo): Todo | undefined => {
    plans.todos = plans.todos.map((todo) => (todo.id === id ? change(todo) : todo));
    return plans.todos.find((todo) => todo.id === id);
  };
  const fill = (todo: Todo, { projectId, categoryId, repeat, steps, ...input }: Input): Todo => ({
    ...todo,
    ...input,
    ...(projectId !== undefined && { project: plans.projects.find(({ id }) => id === projectId) ?? null }),
    ...(categoryId !== undefined && { category: plans.categories.find(({ id }) => id === categoryId) ?? null }),
    ...(repeat !== undefined && {
      repeat: repeat ? ruleFrom(repeat as RepeatChoice, (input.dueDay as string | undefined) ?? todo.dueDay!) : null,
    }),
    ...(steps !== undefined && {
      steps: (steps as { id?: string; title: string }[]).map(
        ({ id, title }) => ({ ...aStep(title), ...todo.steps.find((step) => step.id === id), title }),
      ),
    }),
  });

  /** `undefined` when this address does not belong to the plans, or when nothing is there. */
  function answer(route: string, input: Input = {}): object | null | undefined {
    const [method, address = ""] = route.split(" ");
    const [path = "", query = ""] = address.split("?");
    const [, kind = "", id = "", part = "", partId = ""] = path.split("/");
    switch (`${method} ${kind}`) {
      case "GET todos":
        return id ? plans.todos.find((todo) => todo.id === id) : { todos: plans.todos };
      case "POST todos": {
        const todo = fill(aTodo(), input);
        plans.todos.push(todo);
        return todo;
      }
      case "PATCH todos":
        if (part !== "steps") return changeTodo(id, (todo) => fill(todo, input));
        return changeTodo(id, (todo) => ({
          ...todo,
          steps: todo.steps.map((step) => (step.id === partId ? { ...step, isDone: input.isDone as boolean } : step)),
        }));
      case "PUT todos": {
        const todo = plans.todos.find((one) => one.id === id);
        const next = todo?.repeat && nextAfterFinishing(todo.repeat, todo.dueDay!, todo.dueDay!);
        if (next) plans.todos = [...plans.todos, { ...todo, id: newId(), dueDay: next }];
        return changeTodo(id, (before) => ({ ...before, completedAt: new Date().toISOString() }));
      }
      case "DELETE todos":
        if (part === "done") return changeTodo(id, (todo) => ({ ...todo, completedAt: null }));
        plans.todos = plans.todos.filter((todo) => todo.id !== id);
        return null;

      case "GET projects": {
        if (!id) return { projects: plans.projects.map(counted) };
        const project = plans.projects.find((one) => one.id === id);
        return project && { project: counted(project), todos: plans.todos.filter((todo) => todo.project?.id === id) };
      }
      case "POST projects": {
        const project = aProject(input);
        plans.projects.push(project);
        return project;
      }
      case "PATCH projects": {
        const { isFinished, ...rest } = input;
        const finished = isFinished === undefined ? {} : { finishedAt: isFinished ? new Date().toISOString() : null };
        plans.projects = plans.projects.map((one) => (one.id === id ? { ...one, ...rest, ...finished } : one));
        return plans.projects.find((one) => one.id === id);
      }
      case "DELETE projects": {
        const inProject = (todo: Todo) => todo.project?.id === id;
        plans.todos = query.includes("delete")
          ? plans.todos.filter((todo) => !inProject(todo))
          : plans.todos.map((todo) => (inProject(todo) ? { ...todo, project: null } : todo));
        plans.projects = plans.projects.filter((one) => one.id !== id);
        return null;
      }

      case "GET categories":
        return { categories: plans.categories, money: plans.moneyCategories };
      case "POST categories": {
        const category = { id: newId(), name: input.name as string };
        const kind = input.kind as CategoryKind | undefined;
        if (kind === "spending" || kind === "income") plans.moneyCategories.push({ ...category, kind });
        else plans.categories.push(category);
        return category;
      }
      case "PATCH categories": {
        for (const one of [...plans.categories, ...plans.moneyCategories]) if (one.id === id) one.name = input.name as string;
        return [...plans.categories, ...plans.moneyCategories].find((one) => one.id === id);
      }
      case "DELETE categories":
        plans.categories = plans.categories.filter((one) => one.id !== id);
        plans.moneyCategories = plans.moneyCategories.filter((one) => one.id !== id);
        return null;

      case "GET calendar":
        return { todos: plans.todos, projects: plans.projects };
      case "GET search": {
        const text = decodeURIComponent(query.replace("text=", "")).toLowerCase();
        return {
          todos: plans.todos.filter(({ title }) => title.toLowerCase().includes(text)),
          projects: plans.projects.filter(({ name }) => name.toLowerCase().includes(text)).map(counted),
        };
      }

      case "GET me":
        return id === "sample-data" ? samples() : undefined;
      case "POST me":
        if (id !== "sample-data") return undefined;
        plans.todos.push(aTodo({ title: "Football with the team", isSample: true }));
        return samples();
      case "DELETE me":
        if (id !== "sample-data") return undefined;
        plans.todos = plans.todos.filter(({ isSample }) => !isSample);
        plans.projects = plans.projects.filter(({ isSample }) => !isSample);
        plans.changedSamples = 0;
        return samples();
    }
    return undefined;
  }
  return plans;
}
