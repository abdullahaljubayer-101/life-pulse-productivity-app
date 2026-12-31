import { planTexts, projectSchema } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { useAdd } from "../../../api/use-add.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useRefreshPlans } from "../../../features/plans/plans.ts";
import { ProjectForm } from "../../../features/projects/project-form.tsx";

export default function NewProjectScreen() {
  const router = useRouter();
  const refresh = useRefreshPlans();
  const add = useAdd("/projects", projectSchema);
  return (
    <Page header={<PageHeader title="New project" color="projects" withBack backTo="/projects" about={planTexts.noProjects} />}>
      <ProjectForm
        button="Add the project"
        send={add}
        onDone={async ({ id }) => {
          await refresh();
          router.replace(`/projects/${id}`);
        }}
      />
    </Page>
  );
}
