import { deleteProjectOptions, nothingSchema, projectSchema, type Project } from "@life-pulse/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { sendToApi } from "../../../../api/client.ts";
import { Answer } from "../../../../components/answer.tsx";
import { AppText } from "../../../../components/app-text.tsx";
import { AskFirst } from "../../../../components/ask-first.tsx";
import { ChoiceRow } from "../../../../components/choice-row.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Page } from "../../../../components/page.tsx";
import { projectQuery, useRefreshPlans } from "../../../../features/plans/plans.ts";
import { useLeavePage } from "../../../../features/plans/use-leave-page.ts";
import { ProjectForm } from "../../../../features/projects/project-form.tsx";

export default function EditProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page header={<PageHeader title="Edit project" color="projects" withBack backTo={`/projects/${id}`} />}>
      <Answer question={useQuery(projectQuery(id))}>{({ project }) => <Edit project={project} />}</Answer>
    </Page>
  );
}

function Edit({ project }: { project: Project }) {
  const { id } = project;
  const refresh = useRefreshPlans();
  const leave = useLeavePage(`/projects/${id}`);
  return (
    <>
      <ProjectForm
        first={project}
        button="Save"
        send={(input) => sendToApi("PATCH", `/projects/${id}`, projectSchema, input)}
        onDone={async () => {
          await refresh();
          leave();
        }}
      />
      <DeletePart project={project} />
    </>
  );
}

function DeletePart({ project }: { project: Project }) {
  const { id, todoCount } = project;
  const router = useRouter();
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const [todos, setTodos] = useState<"keep" | "delete">("keep");
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/projects/${id}?todos=${todos}`, nothingSchema),
    onSuccess: async () => {
      // Past the page of the project, which is not there any more.
      router.dismissTo("/projects");
      queryClient.removeQueries({ queryKey: projectQuery(id).queryKey });
      await refresh();
    },
  });
  return (
    <AskFirst
      button="Delete the project"
      question={
        todoCount > 0 ? (
          <ChoiceRow label="What happens to its to-dos?" choices={deleteProjectOptions(project)} value={todos} onChange={setTodos} />
        ) : (
          <AppText>Do you want to delete it?</AppText>
        )
      }
      confirm="Delete the project"
      isSending={remove.isPending || remove.isSuccess}
      error={remove.error}
      onConfirm={() => remove.mutate()}
    />
  );
}
