import {
  dayIn, daysLeftText, longDayText, planTexts, projectListsOf, projectSchema, sections, type ChangeProject, type Project, type Todo,
} from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { ListPlus, Pencil, Plus } from "lucide-react";
import { useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { Dots } from "../../components/dots.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { projectQuery, useRefreshPlans } from "../plans/plans.ts";
import { useBack } from "../plans/use-back.ts";
import { useCalmTodos, usePlans } from "../plans/use-plans.ts";
import { useIsGuest, useProfile } from "../session/use-session.ts";
import { TodoList } from "../todos/todo-list.tsx";
import { SharePart } from "./share-part.tsx";

export function ProjectPage() {
  const { id = "" } = useParams();
  usePageTitle("Project");
  return <Answer question={usePlans(projectQuery(id))}>{({ project, todos }) => <OneProject project={project} todos={todos} />}</Answer>;
}

function OneProject({ project, todos }: { project: Project; todos: Todo[] }) {
  const { id, name, deadline, finishedAt, group } = project;
  const { timeZone, id: myId } = useProfile();
  const isGuest = useIsGuest();
  const today = dayIn(timeZone, new Date());
  const refresh = useRefreshPlans();
  const finish = useMutation({
    mutationFn: (change: ChangeProject) => sendToApi("PATCH", `/projects/${id}`, projectSchema, change),
    onSuccess: refresh,
  });
  // Counted here and not by the API, so the number moves with the first tap.
  const doneCount = todos.filter(({ completedAt }) => completedAt !== null).length;
  const { next, done } = projectListsOf(useCalmTodos(todos));
  const isFinished = finishedAt !== null;

  return (
    <>
      <PageHeader title={name} color="projects" back={useBack(group ? { to: `/groups/${group.id}`, name: group.name } : { to: "/projects", name: sections.projects.name })}>
        <div className="flex flex-wrap items-end justify-between gap-x-6">
          <p className="text-5xl font-semibold">
            {doneCount}/{todos.length}
          </p>
          {isFinished ? (
            <p className="font-medium">Finished</p>
          ) : (
            deadline && (
              <p>
                {longDayText(deadline, today)}, <span className="font-medium">{daysLeftText(deadline, today)}</span>
              </p>
            )
          )}
        </div>
        {todos.length > 0 && <Dots done={doneCount} all={todos.length} />}
        <p className="text-sm">{planTexts.whoSees(project, myId)}</p>
      </PageHeader>
      <div className="flex flex-wrap gap-2.5 px-1">
        <ButtonLink to={`/todos/new?project=${id}`}>
          <Plus aria-hidden size={20} />
          Add a to-do
        </ButtonLink>
        {!isGuest && (
          <>
            <ButtonLink to={`/projects/${id}/edit`} look="quiet">
              <Pencil aria-hidden size={18} />
              Edit
            </ButtonLink>
            <Button look="quiet" disabled={finish.isPending} onClick={() => finish.mutate({ isFinished: !isFinished })}>
              {isFinished ? "Open it again" : "Finish the project"}
            </Button>
          </>
        )}
      </div>
      {finish.error && <ErrorText>{finish.error.message}</ErrorText>}
      <div className="flex flex-col gap-6 px-1">
        <TodoList name="Next" todos={next} now={todos} isInProject />
        <TodoList name="Done" todos={done} now={todos} isInProject />
      </div>
      {!isGuest && (
        <div className="flex max-w-2xl flex-col px-1">
          <SharePart key={group?.id} project={project} />
        </div>
      )}
      {todos.length === 0 && <StateMessage icon={ListPlus} title="No to-dos yet" text={planTexts.noTodosInProject} />}
    </>
  );
}
