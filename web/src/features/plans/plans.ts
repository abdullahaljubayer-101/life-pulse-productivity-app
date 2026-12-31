import {
  calendarSchema,
  categoriesSchema,
  projectPageSchema,
  projectsSchema,
  samplesSchema,
  searchSchema,
  todoSchema,
  todosSchema,
  type Day,
  type Todo,
} from "@life-pulse/shared";
import { queryOptions, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";

// Everything that the app asks about to-dos, projects and the calendar. All of it hangs together: one to-do can be in a
// list, in a project and in the calendar. So the names of these questions all start in the same way.

export const plansKey = ["plans"];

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

/** After a change that can touch every page. The next page then shows it at once, and not a moment later. */
export function useRefreshPlans() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: plansKey, refetchType: "all" });
}
