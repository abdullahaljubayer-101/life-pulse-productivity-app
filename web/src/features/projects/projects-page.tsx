import { planTexts, projectOrder, sections } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { Folder, Plus } from "lucide-react";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { ButtonLink } from "../../components/button.tsx";
import { DayTabs } from "../../components/day-tabs.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { projectsQuery } from "../plans/plans.ts";
import { ProjectBlock } from "./project-block.tsx";

export function ProjectsPage() {
  const { name, color } = sections.projects;
  usePageTitle(name);
  return (
    <>
      <PageHeader title={name} color={color} action={<SearchLink />}>
        <DayTabs />
      </PageHeader>
      <ButtonLink to="/projects/new" className="mx-1 self-start">
        <Plus aria-hidden size={20} />
        Add a project
      </ButtonLink>
      <Answer question={useQuery(projectsQuery)}>
        {({ projects }) =>
          projects.length === 0 ? (
            <StateMessage icon={Folder} title="No projects yet" text={planTexts.noProjects} />
          ) : (
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {projects.toSorted(projectOrder).map((project) => (
                <li key={project.id} className="flex">
                  <ProjectBlock project={project} />
                </li>
              ))}
            </ul>
          )
        }
      </Answer>
    </>
  );
}
