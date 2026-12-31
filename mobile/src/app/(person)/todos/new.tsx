import { dayIn, emptyTodoForm, todoSchema } from "@life-pulse/shared";
import { useLocalSearchParams } from "expo-router";
import { useAdd } from "../../../api/use-add.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useRefreshPlans } from "../../../features/plans/plans.ts";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { useProfile } from "../../../features/session/use-session.ts";
import { TodoForm } from "../../../features/todos/todo-form.tsx";

/** `day` comes from the calendar and `project` from a project. */
export default function NewTodoScreen() {
  const { day, project } = useLocalSearchParams<{ day?: string; project?: string }>();
  const { timeZone } = useProfile();
  const refresh = useRefreshPlans();
  const add = useAdd("/todos", todoSchema);
  const leave = useLeavePage("/todos");
  const dueDay = day ?? (project ? "" : dayIn(timeZone, new Date()));
  return (
    <Page header={<PageHeader title="New to-do" color="todos" withBack backTo="/todos" />}>
      <TodoForm
        first={emptyTodoForm({ dueDay, projectId: project ?? "" })}
        button="Add the to-do"
        send={add}
        onDone={async () => {
          await refresh();
          leave();
        }}
      />
    </Page>
  );
}
