import { changedParts, deleteProjectOptions, groupTexts, projectAnswer, type NewProject, type Project } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Answer } from "../../../../components/answer.tsx";
import { AppText } from "../../../../components/app-text.tsx";
import { AskFirst } from "../../../../components/ask-first.tsx";
import { ChoiceRow } from "../../../../components/choice-row.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Page } from "../../../../components/page.tsx";
import { useLeavePage } from "../../../../features/plans/use-leave-page.ts";
import { change, usePlan } from "../../../../features/plans/use-plans.ts";
import { ProjectForm } from "../../../../features/projects/project-form.tsx";

export default function EditProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page header={<PageHeader title="Edit project" color="projects" withBack backTo={`/projects/${id}`} />}>
      <Answer question={usePlan("project", projectAnswer, id)}>{({ project }) => <Edit project={project} />}</Answer>
    </Page>
  );
}

function Edit({ project }: { project: Project }) {
  // As it was when this page opened, so that only the person's own changes count.
  const [first] = useState(project);
  const { id, name, deadline } = first;
  const leave = useLeavePage(`/projects/${id}`);
  const save = async (input: NewProject) => {
    const parts = changedParts<NewProject>({ name, deadline }, input);
    if (Object.keys(parts).length > 0) await change("project.change", id, parts);
    leave();
  };
  return (
    <>
      <ProjectForm first={first} button="Save" send={save} />
      <DeletePart project={project} />
    </>
  );
}

function DeletePart({ project }: { project: Project }) {
  const { id, todoCount, group, canDelete } = project;
  const router = useRouter();
  const [todos, setTodos] = useState<"keep" | "delete">("keep");
  const remove = useMutation({
    mutationFn: () => change("project.remove", id, { todos: group ? "delete" : todos }),
    // Past the page of the project, which is not there any more.
    onSuccess: () => router.dismissTo("/projects"),
  });
  if (!canDelete) return <AppText color="quiet">{groupTexts.onlySharerDeletes(project)}</AppText>;
  return (
    <AskFirst
      button="Delete the project"
      question={
        group ? (
          <AppText>{groupTexts.deleteShared}</AppText>
        ) : todoCount > 0 ? (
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
