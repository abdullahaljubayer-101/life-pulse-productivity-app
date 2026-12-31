import { deleteProjectOptions, nothingSchema, projectSchema, type Project } from "@life-pulse/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { projectQuery, useRefreshPlans } from "../plans/plans.ts";
import { ProjectForm } from "./project-form.tsx";

export function EditProjectPage() {
  const { id = "" } = useParams();
  usePageTitle("Edit project");
  return <Answer question={useQuery(projectQuery(id))}>{({ project }) => <Edit project={project} />}</Answer>;
}

function Edit({ project }: { project: Project }) {
  const { id, name } = project;
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  return (
    <>
      <PageHeader title="Edit project" color="projects" back={{ to: `/projects/${id}`, name }} />
      <ProjectForm
        first={project}
        button="Save"
        send={(input) => sendToApi("PATCH", `/projects/${id}`, projectSchema, input)}
        onDone={async () => {
          await refresh();
          await navigate(`/projects/${id}`, { replace: true });
        }}
      />
      <DeletePart project={project} />
    </>
  );
}

function DeletePart({ project }: { project: Project }) {
  const { id, todoCount } = project;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const [todos, setTodos] = useState<"keep" | "delete">("keep");
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/projects/${id}?todos=${todos}`, nothingSchema),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: projectQuery(id).queryKey });
      await refresh();
      await navigate("/projects", { replace: true });
    },
  });
  return (
    <div className="flex max-w-md flex-col border-t border-line px-1 pt-5">
      <AskFirst
        button="Delete the project"
        question={
          todoCount > 0 ? (
            <ChoiceRow label="What happens to its to-dos?" choices={deleteProjectOptions(project)} value={todos} onChange={setTodos} />
          ) : (
            <p>Do you want to delete it?</p>
          )
        }
        confirm="Delete the project"
        isSending={remove.isPending || remove.isSuccess}
        error={remove.error}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
