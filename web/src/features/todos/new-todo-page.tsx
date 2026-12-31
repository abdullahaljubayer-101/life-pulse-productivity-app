import { dayIn, emptyTodoForm, isDay, todoSchema } from "@life-pulse/shared";
import { useNavigate, useSearchParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { PageHeader } from "../../components/page-header.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { TodoForm } from "./todo-form.tsx";

/** `?day=` comes from the calendar and `?project=` from a project. Afterwards, the page goes back there. */
export function NewTodoPage() {
  usePageTitle("New to-do");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const { timeZone } = useProfile();
  const day = params.get("day") ?? "";
  const projectId = params.get("project") ?? "";

  const back = projectId
    ? { to: `/projects/${projectId}`, name: "Project" }
    : isDay(day)
      ? { to: `/calendar?day=${day}`, name: "Calendar" }
      : { to: "/todos", name: "To-dos" };
  const dueDay = isDay(day) ? day : projectId ? "" : dayIn(timeZone, new Date());

  return (
    <>
      <PageHeader title="New to-do" color="todos" back={back} />
      <TodoForm
        first={emptyTodoForm({ dueDay, projectId })}
        button="Add the to-do"
        send={(input) => sendToApi("POST", "/todos", todoSchema, input)}
        onDone={async () => {
          await refresh();
          await navigate(back.to, { replace: true });
        }}
      />
    </>
  );
}
