import { changedParts, deleteProjectOptions, groupTexts, nothingSchema, projectSchema, type NewProject, type Project } from "@life-pulse/shared";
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
  // As it was when this page opened, so that only the person's own changes are sent.
  const [first] = useState(project);
  const { id, name } = first;
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const save = async (input: NewProject) => {
    const change = changedParts<NewProject>({ name, deadline: first.deadline }, input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/projects/${id}`, projectSchema, change) : first;
  };
  return (
    <>
      <PageHeader title="Edit project" color="projects" back={{ to: `/projects/${id}`, name }} />
      <ProjectForm
        first={first}
        button="Save"
        send={save}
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
  const { id, todoCount, group, canDelete } = project;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const [todos, setTodos] = useState<"keep" | "delete">("keep");
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/projects/${id}?todos=${group ? "delete" : todos}`, nothingSchema),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: projectQuery(id).queryKey });
      await refresh();
      await navigate("/projects", { replace: true });
    },
  });
  if (!canDelete) return <p className="max-w-md border-t border-line px-1 pt-5 text-quiet-text">{groupTexts.onlySharerDeletes(project)}</p>;
  return (
    <div className="flex max-w-md flex-col border-t border-line px-1 pt-5">
      <AskFirst
        button="Delete the project"
        question={
          group ? (
            <p>{groupTexts.deleteShared}</p>
          ) : todoCount > 0 ? (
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
