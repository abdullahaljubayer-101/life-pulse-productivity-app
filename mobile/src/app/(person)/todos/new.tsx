import { dayIn, emptyTodoForm } from "@life-pulse/shared";
import { useLocalSearchParams } from "expo-router";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { add } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";
import { TodoForm } from "../../../features/todos/todo-form.tsx";

/** `day` comes from the calendar and `project` from a project. */
export default function NewTodoScreen() {
  const { day, project } = useLocalSearchParams<{ day?: string; project?: string }>();
  const { timeZone } = useProfile();
  const leave = useLeavePage("/todos");
  const dueDay = day ?? (project ? "" : dayIn(timeZone, new Date()));
  return (
    <Page header={<PageHeader title="New to-do" color="todos" withBack backTo="/todos" />}>
      <TodoForm
        first={emptyTodoForm({ dueDay, projectId: project ?? "" })}
        button="Add the to-do"
        send={(input) => add("todo.add", input).then(leave)}
      />
    </Page>
  );
}
