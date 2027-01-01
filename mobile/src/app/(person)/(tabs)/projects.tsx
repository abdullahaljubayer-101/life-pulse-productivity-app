import { planTexts, projectOrder, projectsAnswer, sections } from "@life-pulse/shared";
import { Folder } from "lucide-react-native";
import { AddLink } from "../../../components/add-link.tsx";
import { Answer } from "../../../components/answer.tsx";
import { DayTabs } from "../../../components/day-tabs.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { usePlans } from "../../../features/plans/use-plans.ts";
import { ProjectBlock } from "../../../features/projects/project-block.tsx";

export default function ProjectsScreen() {
  const { name, color } = sections.projects;
  const header = (
    <PageHeader title={name} color={color} action={<HeaderSearch />}>
      <DayTabs on="block" />
    </PageHeader>
  );
  return (
    <Page header={header}>
      <AddLink title="Add a project" href="/projects/new" />
      <Answer question={usePlans(projectsAnswer)}>
        {({ projects }) =>
          projects.length === 0 ? (
            <StateMessage icon={Folder} title="No projects yet" text={planTexts.noProjects} />
          ) : (
            [...projects].sort(projectOrder).map((project) => <ProjectBlock key={project.id} project={project} />)
          )
        }
      </Answer>
    </Page>
  );
}
