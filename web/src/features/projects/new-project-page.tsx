import { planTexts, projectSchema, sections } from "@life-pulse/shared";
import { useNavigate } from "react-router";
import { useAdd } from "../../api/use-add.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { PageHeader } from "../../components/page-header.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { ProjectForm } from "./project-form.tsx";

export function NewProjectPage() {
  usePageTitle("New project");
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const add = useAdd("/projects", projectSchema);
  return (
    <>
      <PageHeader title="New project" color="projects" back={{ to: "/projects", name: sections.projects.name }}>
        <p>{planTexts.noProjects}</p>
      </PageHeader>
      <ProjectForm
        button="Add the project"
        send={add}
        onDone={async ({ id }) => {
          await refresh();
          await navigate(`/projects/${id}`, { replace: true });
        }}
      />
    </>
  );
}
