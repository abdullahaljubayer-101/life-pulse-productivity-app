import { planTexts, projectSchema, sections } from "@life-pulse/shared";
import { useNavigate, useSearchParams } from "react-router";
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
  const groupId = useSearchParams()[0].get("group") ?? "";
  return (
    <>
      <PageHeader title="New project" color="projects" back={groupId ? { to: `/groups/${groupId}`, name: "Group" } : { to: "/projects", name: sections.projects.name }}>
        <p>{planTexts.noProjects}</p>
      </PageHeader>
      <ProjectForm
        groupId={groupId}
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
