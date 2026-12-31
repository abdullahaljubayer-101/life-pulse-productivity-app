import { addDays, dayIn, planTexts, sections, todoListsOf, type Todo } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { CircleCheck, Plus } from "lucide-react-native";
import { Answer } from "../../../components/answer.tsx";
import { Button } from "../../../components/button.tsx";
import { DayTabs } from "../../../components/day-tabs.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { todosQuery } from "../../../features/plans/plans.ts";
import { useCalmTodos, usePlans } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";
import { TodoList } from "../../../features/todos/todo-list.tsx";

export default function TodosScreen() {
  const router = useRouter();
  const { name, color } = sections.todos;
  const header = (
    <PageHeader title={name} color={color} action={<HeaderSearch />}>
      <DayTabs on="block" />
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Button title="Add a to-do" icon={Plus} role="link" onPress={() => router.push("/todos/new")} className="mx-1 self-start" />
      <Answer question={usePlans(todosQuery)}>{({ todos }) => <Lists todos={todos} />}</Answer>
    </Page>
  );
}

function Lists({ todos }: { todos: Todo[] }) {
  const { timeZone } = useProfile();
  const now = new Date();
  const today = dayIn(timeZone, now);
  const lists = todoListsOf(useCalmTodos(todos), { timeZone, now });
  const dayOf = { now: today, done: today, tomorrow: addDays(today, 1), later: undefined, someday: undefined };
  if (todos.length === 0) return <StateMessage icon={CircleCheck} title="Nothing to do" text={planTexts.noTodos} />;
  return lists.map(({ key, name, todos: listed }) => <TodoList key={key} name={name} todos={listed} now={todos} day={dayOf[key]} />);
}
