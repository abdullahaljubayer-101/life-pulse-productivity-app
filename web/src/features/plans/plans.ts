import {
  calendarSchema,
  categoriesSchema,
  chatsSchema,
  entrySchema,
  groupPageSchema,
  groupsSchema,
  habitSchema,
  habitsSchema,
  homeSchema,
  moneyMonthSchema,
  projectPageSchema,
  projectsSchema,
  samplesSchema,
  searchSchema,
  todoSchema,
  todosSchema,
  type Day,
  type Habit,
  type Month,
  type Todo,
} from "@life-pulse/shared";
import { queryOptions, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";

// Everything that the app asks about to-dos, projects, habits, money and the calendar. All of it hangs together: one
// to-do can be in a list, in a project, in the calendar and on Home. So the names of these questions all start in the
// same way.

export const plansKey = ["plans"];

export const homeQuery = queryOptions({
  queryKey: [...plansKey, "home"],
  queryFn: () => getFromApi("/home", homeSchema),
});
export const todosQuery = queryOptions({
  queryKey: [...plansKey, "todos"],
  queryFn: () => getFromApi("/todos", todosSchema),
});
/** As a list with one to-do, because every answer with to-dos has the same form. */
export const todoQuery = (id: string) =>
  queryOptions({
    queryKey: [...plansKey, "todo", id],
    queryFn: async () => ({ todos: [await getFromApi(`/todos/${id}`, todoSchema)] }),
  });
export const projectsQuery = queryOptions({
  queryKey: [...plansKey, "projects"],
  queryFn: () => getFromApi("/projects", projectsSchema),
});
export const projectQuery = (id: string) =>
  queryOptions({ queryKey: [...plansKey, "project", id], queryFn: () => getFromApi(`/projects/${id}`, projectPageSchema) });
export const groupsQuery = queryOptions({
  queryKey: [...plansKey, "groups"],
  queryFn: () => getFromApi("/groups", groupsSchema),
});
export const groupQuery = (id: string) =>
  queryOptions({ queryKey: [...plansKey, "group", id], queryFn: () => getFromApi(`/groups/${id}`, groupPageSchema) });
/** How many messages are new in each group. Nothing calls the app when it is not open, so it asks now and then. */
export const chatsQuery = queryOptions({
  queryKey: [...plansKey, "chats"],
  queryFn: () => getFromApi("/chats", chatsSchema),
  refetchInterval: 60_000,
});
export const habitsQuery = queryOptions({
  queryKey: [...plansKey, "habits"],
  queryFn: () => getFromApi("/habits", habitsSchema),
});
/** As a list with one habit, like `todoQuery`. */
export const habitQuery = (id: string) =>
  queryOptions({
    queryKey: [...plansKey, "habit", id],
    queryFn: async () => ({ habits: [await getFromApi(`/habits/${id}`, habitSchema)] }),
  });
export const moneyQuery = (month: Month) =>
  queryOptions({ queryKey: [...plansKey, "money", month], queryFn: () => getFromApi(`/money/months/${month}`, moneyMonthSchema) });
export const entryQuery = (id: string) =>
  queryOptions({ queryKey: [...plansKey, "entry", id], queryFn: () => getFromApi(`/money/entries/${id}`, entrySchema) });
export const calendarQuery = (from: Day, to: Day) =>
  queryOptions({
    queryKey: [...plansKey, "calendar", from, to],
    queryFn: () => getFromApi(`/calendar?from=${from}&to=${to}`, calendarSchema),
  });
export const searchQuery = (text: string) =>
  queryOptions({
    queryKey: [...plansKey, "search", text],
    queryFn: () => getFromApi(`/search?text=${encodeURIComponent(text)}`, searchSchema),
    enabled: text !== "",
  });
export const categoriesQuery = queryOptions({
  queryKey: [...plansKey, "categories"],
  queryFn: () => getFromApi("/categories", categoriesSchema),
});
export const samplesQuery = queryOptions({
  queryKey: [...plansKey, "samples"],
  queryFn: () => getFromApi("/me/sample-data", samplesSchema),
});

/** Puts a to-do as the API has saved it into every answer that holds it. */
export function keepTodo(queryClient: QueryClient, saved: Todo): void {
  queryClient.setQueriesData<{ todos?: Todo[] | number }>({ queryKey: plansKey }, (answer) =>
    Array.isArray(answer?.todos)
      ? { ...answer, todos: answer.todos.map((todo) => (todo.id === saved.id ? saved : todo)) }
      : answer,
  );
}

/** The same for a habit. */
export function keepHabit(queryClient: QueryClient, saved: Habit): void {
  queryClient.setQueriesData<{ habits?: Habit[] | number }>({ queryKey: plansKey }, (answer) =>
    Array.isArray(answer?.habits)
      ? { ...answer, habits: answer.habits.map((habit) => (habit.id === saved.id ? saved : habit)) }
      : answer,
  );
}

/** After a change that can touch every page. The next page then shows it at once, and not a moment later. */
export function useRefreshPlans() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: plansKey, refetchType: "all" });
}
