import { addDays, dayIn, planTexts, sections, todoListsOf, type Todo } from "@life-pulse/shared";
import { CircleCheck, Plus } from "lucide-react";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { ButtonLink } from "../../components/button.tsx";
import { DayTabs } from "../../components/day-tabs.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { todosQuery } from "../plans/plans.ts";
import { useCalmTodos, useTodos } from "../plans/use-todos.ts";
import { useProfile } from "../session/use-session.ts";
import { TodoList } from "./todo-list.tsx";

export function TodosPage() {
  const { name, color } = sections.todos;
  usePageTitle(name);
  return (
    <>
      <PageHeader title={name} color={color} action={<SearchLink />}>
        <DayTabs />
      </PageHeader>
      <Answer question={useTodos(todosQuery)}>{({ todos }) => <Lists todos={todos} />}</Answer>
    </>
  );
}

function Lists({ todos }: { todos: Todo[] }) {
  const { timeZone } = useProfile();
  const now = new Date();
  const today = dayIn(timeZone, now);
  const lists = todoListsOf(useCalmTodos(todos), { timeZone, now });
  const dayOf = { now: today, done: today, tomorrow: addDays(today, 1), later: undefined, someday: undefined };

  return (
    <div className="flex flex-col gap-6 px-1">
      <ButtonLink to="/todos/new" className="self-start">
        <Plus aria-hidden size={20} />
        Add a to-do
      </ButtonLink>
      {lists.map(({ key, name, todos: listed }) => (
        <TodoList key={key} name={name} todos={listed} now={todos} day={dayOf[key]} />
      ))}
      {todos.length === 0 && <StateMessage icon={CircleCheck} title="Nothing to do" text={planTexts.noTodos} />}
    </div>
  );
}
