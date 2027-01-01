import { planTexts } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { add } from "../../../features/plans/use-plans.ts";
import { ProjectForm } from "../../../features/projects/project-form.tsx";

export default function NewProjectScreen() {
  const router = useRouter();
  return (
    <Page header={<PageHeader title="New project" color="projects" withBack backTo="/projects" about={planTexts.noProjects} />}>
      <ProjectForm
        button="Add the project"
        send={async (input) => router.replace(`/projects/${await add("project.add", input)}`)}
      />
    </Page>
  );
}
