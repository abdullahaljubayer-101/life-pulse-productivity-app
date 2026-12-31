import { planTexts, projectSchema } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { sendToApi } from "../../../api/client.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useRefreshPlans } from "../../../features/plans/plans.ts";
import { ProjectForm } from "../../../features/projects/project-form.tsx";

export default function NewProjectScreen() {
  const router = useRouter();
  const refresh = useRefreshPlans();
  return (
    <Page header={<PageHeader title="New project" color="projects" withBack backTo="/projects" about={planTexts.noProjects} />}>
      <ProjectForm
        button="Add the project"
        send={(input) => sendToApi("POST", "/projects", projectSchema, input)}
        onDone={async ({ id }) => {
          await refresh();
          router.replace(`/projects/${id}`);
        }}
      />
    </Page>
  );
}
