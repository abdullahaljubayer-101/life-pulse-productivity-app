import {
  countAfter, countWhen, dayIn, dayOfHabit, firstCategories, monthAfter, monthOf, nextAfterFinishing, projectOrder, ruleFrom, type Blocked, type Category,
  type CategoryKind, type Currency, type Entry, type GroupPage, type Habit, type Member, type Message, type MoneyCategory, type MoneyMonth, type Project, type ReactionEmoji, type RepeatChoice, type Reported, type Seen, type Step, type Todo,
} from "../src/index.ts";

// To-dos, projects, habits, money and categories as the API answers them, for the tests of both apps. The real rules are
// tested in the API.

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
  group: null,
  assignee: null,
  completedBy: null,
  canDelete: true,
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
  group: null,
  sharedBy: null,
  canDelete: true,
  canStopSharing: false,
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

/** The person of the tests, in both apps. */
export const myId = "4c1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e6f";
export const aMember = (name: string, fields: Partial<Member> = {}): Member => ({ id: newId(), name, kind: "person", isOwner: false, ...fields });
export const aMessage = (fields: Partial<Message> = {}): Message => ({
  id: newId(),
  groupId: newId(),
  number: 1,
  change: 1,
  kind: "text",
  author: null,
  text: "Hello",
  photo: null,
  todo: null,
  notice: null,
  replyTo: null,
  reactions: [],
  createdAt: new Date().toISOString(),
  editedAt: null,
  isDeleted: false,
  ...fields,
});
/** A group of Tisha. Without other members, she is alone in it. */
export function aGroup({ name = "Weekend Team", isOwner = true, isSample = false, others = [], ...fields }: { name?: string; isOwner?: boolean; isSample?: boolean; others?: Member[] } & Partial<GroupPage> = {}): GroupPage {
  const members = [aMember("Tisha", { id: myId, isOwner }), ...others];
  return { group: { id: newId(), name, isOwner, isSample, members }, invite: null, canInvite: true, removed: [], ...fields };
}

type Input = Record<string, unknown>;

export function fakePlans() {
  const plans = {
    todos: [] as Todo[],
    projects: [] as Project[],
    groups: [] as GroupPage[],
    habits: [] as Habit[],
    entries: [] as Entry[],
    /** The budget of each month that has one of its own. */
    budgets: {} as Record<string, number | null>,
    /** The one of the person. */
    currency: "BDT" as Currency,
    categories: ["Health", "Home", "Study", "Work"].map((name): Category => ({ id: newId(), name })),
    moneyCategories: (["spending", "income"] as const).flatMap((kind) =>
      firstCategories[kind].map((name): MoneyCategory => ({ id: newId(), name, kind })),
    ),
    /** How many samples the API says were changed. */
    changedSamples: 0,
    /** The chat of each group. */
    messages: [] as Message[],
    reads: [] as { groupId: string; personId: string; number: number }[],
    online: [] as string[],
    blocked: [] as Blocked[],
    /** The answer to a report. */
    reported: { isSent: true, email: null } as Reported,
    room: { messages: "enough", photos: "enough" } as Seen["room"],
    /** Somebody writes. */
    say: (groupId: string, author: Member, text: string, fields: Partial<Message> = {}): Message => {
      const own = plans.messages.filter((one) => one.groupId === groupId);
      const message = aMessage({
        groupId, text, author: { id: author.id, name: author.name, kind: author.kind }, number: own.length + 1, change: changeOf(groupId) + 1, ...fields,
      });
      plans.messages.push(message);
      return message;
    },
    answer,
  };
  const changeOf = (groupId: string) => Math.max(0, ...plans.messages.filter((one) => one.groupId === groupId).map(({ change }) => change));
  const changeMessage = (id: string, change: (message: Message) => Partial<Message>): Message => {
    const next = (one: Message) => ({ ...one, ...change(one), change: changeOf(one.groupId) + 1 });
    plans.messages = plans.messages.map((one) => (one.id === id ? next(one) : one));
    return plans.messages.find((one) => one.id === id)!;
  };
  /** The routes of a chat, like the real API answers them. Live messages are off. */
  const chatAnswer = (method: string, groupId: string, part: string, id: string, query: string, input: Input, emoji: string): object | null | undefined => {
    const all = plans.messages.filter((one) => one.groupId === groupId).sort((a, b) => a.number - b.number);
    switch (`${method} ${part}`) {
      case "GET messages": {
        const change = changeOf(groupId);
        const [, since] = /since=(\d+)/.exec(query) ?? [];
        const [, start = Infinity] = /before=(\d+)/.exec(query) ?? [];
        if (since) return { messages: all.filter((one) => one.change > Number(since)).sort((a, b) => a.change - b.change), change, hasMore: false, firstNumber: all[0]?.number ?? 1 };
        const before = all.filter(({ number }) => number < Number(start));
        return { messages: before.slice(-50), change, hasMore: before.length > 50, firstNumber: all[0]?.number ?? 1 };
      }
      case "POST messages": {
        const first = all.find((one) => one.id === input.replyToId);
        const todo = plans.todos.find((one) => one.id === input.todoId);
        return (
          all.find((one) => one.id === input.id) ??
          plans.say(groupId, aMember("Tisha", { id: myId }), input.text as string, {
            id: input.id as string,
            kind: todo ? "todo" : "text",
            todo: todo ? { id: todo.id, title: todo.title, isDone: todo.completedAt !== null, assignee: todo.assignee } : null,
            replyTo: first ? { id: first.id, author: first.author, text: first.text, hasPhoto: first.photo !== null, isDeleted: false } : null,
          })
        );
      }
      case "PATCH messages":
        return changeMessage(id, () => ({ text: input.text as string, editedAt: new Date().toISOString() }));
      case "PUT messages":
      case "DELETE messages":
        if (!emoji) return changeMessage(id, () => ({ text: "", photo: null, todo: null, replyTo: null, reactions: [], isDeleted: true }));
        return changeMessage(id, ({ reactions }) => {
          const people = reactions.find((one) => one.emoji === emoji)?.people.filter((one) => one !== myId) ?? [];
          const others = reactions.filter((one) => one.emoji !== emoji);
          const now = method === "PUT" ? [...people, myId] : people;
          return { reactions: now.length > 0 ? [...others, { emoji: emoji as ReactionEmoji, people: now }] : others };
        });
      case "POST seen":
        return { online: plans.online, reads: plans.reads.flatMap(({ groupId: one, ...read }) => (one === groupId ? [read] : [])), change: changeOf(groupId), isLive: false, room: plans.room };
      case "POST channel":
        return { live: null };
      case "POST typing":
        return null;
      case "PUT read":
        plans.reads = [...plans.reads.filter((one) => one.groupId !== groupId || one.personId !== myId), { groupId, personId: myId, number: input.number as number }];
        return null;
      case "POST sample-answer": {
        const sample = plans.groups.find(({ group }) => group.id === groupId)!.group.members.find(({ kind }) => kind === "sample")!;
        return { message: all.at(-1)?.author?.id === myId ? plans.say(groupId, sample, "Sounds good to me.") : null };
      }
      case "GET photos":
        return { url: `https://project.supabase.co/${id}.jpg`, expiresAt: new Date(Date.now() + 300_000).toISOString() };
      default:
        return undefined;
    }
  };

  const counted = (project: Project): Project => {
    const todos = plans.todos.filter((todo) => todo.project?.id === project.id);
    return { ...project, todoCount: todos.length, doneCount: todos.filter(({ completedAt }) => completedAt).length };
  };
  const samples = () => ({
    todos: plans.todos.filter(({ isSample }) => isSample).length,
    projects: plans.projects.filter(({ isSample }) => isSample).length,
    habits: plans.habits.filter(({ isSample }) => isSample).length,
    entries: plans.entries.filter(({ isSample }) => isSample).length,
    groups: plans.groups.filter(({ group }) => group.isSample).length,
    changed: plans.changedSamples,
  });
  const changeTodo = (id: string, change: (todo: Todo) => Todo): Todo | undefined => {
    plans.todos = plans.todos.map((todo) => (todo.id === id ? change(todo) : todo));
    return plans.todos.find((todo) => todo.id === id);
  };
  const personOf = (id: unknown) => plans.groups.flatMap(({ group }) => group.members).find((one) => one.id === id);
  const named = (one: { id: string; name: string } | undefined) => (one ? { id: one.id, name: one.name } : null);
  const fill = (todo: Todo, { projectId, categoryId, assigneeId, repeat, steps, ...input }: Input): Todo => ({
    ...todo,
    ...input,
    ...(projectId !== undefined && {
      project: plans.projects.find(({ id }) => id === projectId) ?? null,
      group: plans.projects.find(({ id }) => id === projectId)?.group ?? null,
    }),
    ...(assigneeId !== undefined && { assignee: named(personOf(assigneeId)) }),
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

  const changeGroup = (id: string, change: (page: GroupPage) => GroupPage): GroupPage => {
    plans.groups = plans.groups.map((page) => (page.group.id === id ? change(page) : page));
    return plans.groups.find(({ group }) => group.id === id)!;
  };

  const today = () => dayIn("Asia/Dhaka", new Date());
  const changeHabit = (id: string, change: (habit: Habit) => Habit): Habit | undefined => {
    plans.habits = plans.habits.map((habit) => (habit.id === id ? change(habit) : habit));
    return plans.habits.find((habit) => habit.id === id);
  };
  const countHabit = (id: string, day: string, input: Input) =>
    changeHabit(id, (habit) => {
      const before = dayOfHabit(habit, day);
      const count = "add" in input ? countAfter(before.count, input.add as number) : countWhen(input.isDone as boolean, before);
      return { ...habit, days: [...habit.days.filter((one) => one.day !== day), { ...before, count }] };
    });

  const fillEntry = (entry: Entry, { categoryId, ...input }: Input): Entry => {
    const category = plans.moneyCategories.find(({ id }) => id === categoryId);
    return { ...entry, ...input, ...(categoryId !== undefined && { category: category ? { id: category.id, name: category.name } : null }) };
  };
  const monthOfMoney = (month: string): MoneyMonth => {
    const inCurrency = plans.entries.filter(({ currency }) => currency === plans.currency);
    const sumOf = (entries: Entry[]) => entries.reduce((sum, { amount }) => sum + amount, 0);
    const sumsOf = (one: string) => {
      const entries = inCurrency.filter(({ day }) => day.startsWith(one));
      return { spent: sumOf(entries.filter(({ kind }) => kind === "spending")), income: sumOf(entries.filter(({ kind }) => kind === "income")) };
    };
    const entries = inCurrency.filter(({ day }) => day.startsWith(month));
    const spending = Map.groupBy(entries.filter(({ kind }) => kind === "spending"), ({ category }) => category?.id);
    const budgetMonth = Object.keys(plans.budgets).filter((one) => one <= month).sort().at(-1);
    return {
      month,
      currency: plans.currency,
      ...sumsOf(month),
      budget: budgetMonth ? plans.budgets[budgetMonth]! : null,
      byCategory: [...spending.values()].map((all) => ({ category: all[0]!.category, spent: sumOf(all) })).sort((a, b) => b.spent - a.spent),
      entries,
      months: Array.from({ length: 6 }, (_, index) => monthAfter(month, index - 5)).map((one) => ({ month: one, ...sumsOf(one) })),
      otherCurrencies: [...new Set(plans.entries.map(({ currency }) => currency))].filter((one) => one !== plans.currency),
      hasSamples: entries.some(({ isSample }) => isSample),
    };
  };

  /** `undefined` when this address does not belong to the plans, or when nothing is there. */
  function answer(route: string, input: Input = {}): object | null | undefined {
    const [method, address = ""] = route.split(" ");
    const [path = "", query = ""] = address.split("?");
    const [, kind = "", id = "", part = "", partId = "", what = "", emoji = ""] = path.split("/");
    if (what === "report") return plans.reported;
    if (kind === "groups" && ["messages", "seen", "channel", "typing", "read", "photos", "sample-answer"].includes(part)) {
      if (!plans.groups.some(({ group }) => group.id === id)) throw new Error("This group is gone. Give the route an answer of its own.");
      return chatAnswer(method!, id, part, partId, query, input, decodeURIComponent(emoji));
    }
    // A form that is sent again has the same id, and changes what was saved already.
    const { todos, projects, habits, entries, categories, moneyCategories } = plans;
    const isAgain = [todos, projects, habits, entries, categories, moneyCategories].some((all) => all.some((one) => one.id === input.id));
    if (method === "POST" && isAgain) return answer(`PATCH ${path}/${input.id as string}`, input);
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
        const { groupId, ...rest } = input;
        const group = named(plans.groups.find((one) => one.group.id === groupId)?.group);
        const project = aProject({ ...rest, group, ...(group && { sharedBy: { id: myId, name: "Tisha" }, canStopSharing: true }) });
        plans.projects.push(project);
        return project;
      }
      case "PATCH projects": {
        const { isFinished, ...rest } = input;
        const finished = isFinished === undefined ? {} : { finishedAt: isFinished ? new Date().toISOString() : null };
        plans.projects = plans.projects.map((one) => (one.id === id ? { ...one, ...rest, ...finished } : one));
        return plans.projects.find((one) => one.id === id);
      }
      case "PUT projects": {
        const group = named(plans.groups.find((one) => one.group.id === input.groupId)?.group);
        plans.projects = plans.projects.map((one) => (one.id === id ? { ...one, group, sharedBy: { id: myId, name: "Tisha" }, canStopSharing: true } : one));
        plans.todos = plans.todos.map((todo) => (todo.project?.id === id ? { ...todo, group, category: null } : todo));
        return plans.projects.find((one) => one.id === id);
      }
      case "DELETE projects": {
        if (part === "group") {
          const isMine = plans.projects.find((one) => one.id === id)?.sharedBy?.id === myId;
          if (isMine) plans.projects = plans.projects.map((one) => (one.id === id ? { ...one, group: null, sharedBy: null, canDelete: true, canStopSharing: false } : one));
          else plans.projects = plans.projects.filter((one) => one.id !== id);
          return { project: (isMine && plans.projects.find((one) => one.id === id)) || null };
        }
        const inProject = (todo: Todo) => todo.project?.id === id;
        plans.todos = query.includes("delete")
          ? plans.todos.filter((todo) => !inProject(todo))
          : plans.todos.map((todo) => (inProject(todo) ? { ...todo, project: null } : todo));
        plans.projects = plans.projects.filter((one) => one.id !== id);
        return null;
      }

      case "GET habits":
        return id ? plans.habits.find((habit) => habit.id === id) : { habits: plans.habits };
      case "POST habits": {
        if (part === "days") return countHabit(id, partId, input);
        const habit = aHabit(input);
        plans.habits.push(habit);
        return habit;
      }
      case "PUT habits":
        return countHabit(id, partId, input);
      case "PATCH habits": {
        const { isStopped, ...rest } = input;
        const stopped = isStopped === undefined ? {} : { stoppedAt: isStopped ? new Date().toISOString() : null };
        return changeHabit(id, (habit) => ({ ...habit, ...rest, ...stopped }));
      }
      case "DELETE habits":
        plans.habits = plans.habits.filter((habit) => habit.id !== id);
        return null;

      case "GET money":
        return id === "months" ? monthOfMoney(part) : plans.entries.find((entry) => entry.id === part);
      case "POST money": {
        const entry = fillEntry(anEntry(), input);
        plans.entries.push(entry);
        return entry;
      }
      case "PATCH money":
        plans.entries = plans.entries.map((entry) => (entry.id === part ? fillEntry(entry, input) : entry));
        return plans.entries.find((entry) => entry.id === part);
      case "DELETE money":
        plans.entries = plans.entries.filter((entry) => entry.id !== part);
        return null;
      case "PUT money":
        plans.budgets[part] = input.amount as number | null;
        return { month: part, ...input };

      case "PUT blocks":
        plans.blocked = [{ id, name: plans.groups.flatMap(({ group }) => group.members).find((one) => one.id === id)!.name }, ...plans.blocked.filter((one) => one.id !== id)];
        return { blocked: plans.blocked };
      case "DELETE blocks":
        plans.blocked = plans.blocked.filter((one) => one.id !== id);
        return { blocked: plans.blocked };
      case "GET chats":
        return {
          blocked: plans.blocked,
          chats: plans.groups.map(({ group }) => {
            const all = plans.messages.filter(({ groupId, kind, author }) => groupId === group.id && (kind === "notice" || !plans.blocked.some(({ id: one }) => one === author?.id)));
            const readNumber = plans.reads.find((one) => one.groupId === group.id && one.personId === myId)?.number ?? 0;
            const isNew = ({ number, author, kind }: Message) => number > readNumber && author?.id !== myId && kind !== "notice";
            return { groupId: group.id, unread: all.filter(isNew).length, readNumber, change: changeOf(group.id), last: all.at(-1) ?? null };
          }),
        };
      case "GET groups":
        return id ? plans.groups.find(({ group }) => group.id === id) : { groups: plans.groups.map(({ group }) => group) };
      case "POST groups": {
        if (part === "leave") {
          const [left] = plans.groups.filter(({ group }) => group.id === id);
          plans.groups = plans.groups.filter((one) => one !== left);
          plans.projects = plans.projects.filter(({ group }) => group?.id !== id);
          return { isDeleted: left!.group.isOwner && !input.newOwnerId };
        }
        const made = aGroup({ name: input.name as string });
        plans.groups.push(made);
        return made;
      }
      case "PATCH groups":
        return changeGroup(id, (page) => ({ ...page, group: { ...page.group, name: input.name as string } }));
      case "PUT groups":
        return changeGroup(id, (page) => ({ ...page, invite: page.invite ?? { code: "ABCDE23456", expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() } })).invite;
      case "DELETE groups": {
        if (part === "invite") return changeGroup(id, (page) => ({ ...page, invite: null })) && null;
        if (part === "removed") return changeGroup(id, (page) => ({ ...page, removed: page.removed.filter((one) => one.id !== partId) }));
        if (part === "members") {
          return changeGroup(id, ({ group, ...page }) => ({
            ...page,
            group: { ...group, members: group.members.filter((one) => one.id !== partId) },
            removed: [...page.removed, named(group.members.find((one) => one.id === partId))!],
          }));
        }
        plans.groups = plans.groups.filter(({ group }) => group.id !== id);
        return null;
      }

      case "GET home": {
        const { month, currency, spent, income, budget, byCategory } = monthOfMoney(monthOf(today()));
        return {
          todos: plans.todos.filter(({ completedAt, dueDay }) => completedAt !== null || (dueDay !== null && dueDay <= today())),
          habits: plans.habits.filter(({ stoppedAt }) => stoppedAt === null),
          money: { month, currency, spent, income, budget, byCategory },
          project: plans.projects.map(counted).filter(({ finishedAt }) => !finishedAt).sort(projectOrder)[0] ?? null,
        };
      }

      case "GET categories":
        return { categories: plans.categories, money: plans.moneyCategories };
      case "POST categories": {
        const category = { id: (input.id as string | undefined) ?? newId(), name: input.name as string };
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
        return {
          todos: plans.todos,
          projects: plans.projects,
          habitDays: plans.habits.map(({ id, name, reminderTime, stoppedAt, days }) => ({ id, name, reminderTime, isStopped: stoppedAt !== null, days })),
          entries: plans.entries,
        };
      case "GET search": {
        const text = decodeURIComponent(query.replace("text=", "")).toLowerCase();
        return {
          todos: plans.todos.filter(({ title }) => title.toLowerCase().includes(text)),
          projects: plans.projects.filter(({ name }) => name.toLowerCase().includes(text)).map(counted),
          habits: plans.habits.filter(({ name }) => name.toLowerCase().includes(text)),
          entries: plans.entries.filter(({ note, category }) => `${note} ${category?.name ?? ""}`.toLowerCase().includes(text)),
          groups: plans.groups.map(({ group }) => group).filter(({ name }) => name.toLowerCase().includes(text)),
        };
      }

      case "GET me":
        return id === "sample-data" ? samples() : undefined;
      case "POST me":
        if (id !== "sample-data") return undefined;
        if (samples().todos === 0) plans.todos.push(aTodo({ title: "Football with the team", isSample: true }));
        if (samples().habits === 0) plans.habits.push(aHabit({ isSample: true }));
        if (samples().groups === 0) plans.groups.push(aGroup({ others: [aMember("Imran", { kind: "sample" })], isSample: true }));
        if (samples().entries === 0) plans.entries.push(anEntry({ note: "Lunch", day: today(), isSample: true }));
        return samples();
      case "DELETE me":
        if (id !== "sample-data") return undefined;
        plans.todos = plans.todos.filter(({ isSample }) => !isSample);
        plans.projects = plans.projects.filter(({ isSample }) => !isSample);
        plans.habits = plans.habits.filter(({ isSample }) => !isSample);
        plans.entries = plans.entries.filter(({ isSample }) => !isSample);
        plans.groups = plans.groups.filter(({ group }) => !group.isSample);
        plans.changedSamples = 0;
        return samples();
    }
    return undefined;
  }
  return plans;
}
